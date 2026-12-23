# Copyright (c) 2020, Youssef Restom and Contributors
# See license.txt

import csv
import json
import os
import re
import unittest
from unittest.mock import patch

import erpnext
import frappe

from pos_next.pos_next.doctype.pos_closing_shift import pos_closing_shift as pcs

POS_NEXT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _get_all(modes, cash_modes):
	def get_all(doctype, **kwargs):
		return (
			modes
			if doctype == "POS Payment Method"
			else [m for m in kwargs["filters"]["name"][1] if m in cash_modes]
		)

	return get_all


class TestCashModeOfPayment(unittest.TestCase):
	@patch.object(pcs.frappe, "get_value", return_value="Till")
	def test_profile_setting_wins(self, _get_value):
		self.assertEqual(pcs._get_cash_mode_of_payment("P"), "Till")

	@patch.object(pcs.frappe, "get_value", return_value=None)
	def test_first_mode_of_the_type_cash(self, _get_value):
		with patch.object(pcs.frappe, "get_all", side_effect=_get_all(["Card", "Готівка"], {"Готівка"})):
			self.assertEqual(pcs._get_cash_mode_of_payment("P"), "Готівка")

	@patch.object(pcs.frappe, "get_value", return_value=None)
	def test_no_cash_mode_falls_back_to_cash(self, _get_value):
		with patch.object(pcs.frappe, "get_all", side_effect=_get_all(["Card"], set())):
			self.assertEqual(pcs._get_cash_mode_of_payment("P"), "Cash")


class TestProcessInvoice(unittest.TestCase):
	def test_change_is_netted_against_the_cash_mode(self):
		invoice = frappe._dict(
			name="SINV-1",
			posting_date="2026-12-23",
			posting_time="10:53:04",
			customer="Walk-in",
			grand_total=123.45,
			net_total=123.45,
			total_qty=1,
			change_amount=76.5,
			conversion_rate=1,
			taxes=[],
			payments=[frappe._dict(mode_of_payment="Готівка", amount=200)],
		)
		payments = [frappe._dict(mode_of_payment="Готівка", opening_amount=0, expected_amount=0)]
		summary = dict.fromkeys(
			("grand_total", "net_total", "total_quantity", "sales_total", "sales_count"), 0
		)

		txn = pcs._process_invoice(invoice, "sales_invoice", "UAH", "Готівка", payments, [], summary)

		self.assertEqual([(p.mode_of_payment, p.expected_amount) for p in payments], [("Готівка", 123.5)])
		self.assertEqual(txn.posting_time, "10:53:04")


class TestEodReportPrintFormat(unittest.TestCase):
	def test_reads_only_existing_pos_profile_fields(self):
		path = os.path.join(POS_NEXT, "print_format", "pos_next_eod_report", "pos_next_eod_report.json")
		with open(path) as f:
			html = json.load(f)["html"]
		read = set(re.findall(r"get_value\('POS Profile', [^,]+, '(\w+)'\)", html))

		stock = os.path.join(
			os.path.dirname(erpnext.__file__), "accounts", "doctype", "pos_profile", "pos_profile.json"
		)
		with open(stock) as f:
			fields = {df["fieldname"] for df in json.load(f)["fields"] if df.get("fieldname")}
		with open(os.path.join(POS_NEXT, "custom", "pos_profile.json")) as f:
			fields |= {cf["fieldname"] for cf in json.load(f)["custom_fields"]}

		self.assertTrue(read)
		self.assertLessEqual(read, fields)

	def test_every_label_has_a_ukrainian_row(self):
		path = os.path.join(POS_NEXT, "print_format", "pos_next_eod_report", "pos_next_eod_report.json")
		with open(path) as f:
			html = json.load(f)["html"]
		labels = set(re.findall(r'_\("([^"]+)"\)', html))
		with open(os.path.join(os.path.dirname(POS_NEXT), "translations", "uk.csv"), encoding="utf-8") as f:
			keys = {row[0] for row in csv.reader(f) if row}

		self.assertGreater(len(labels), 20)
		self.assertEqual(labels - keys, set())
