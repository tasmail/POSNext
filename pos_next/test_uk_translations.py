# Copyright (c) 2026, BrainWise and contributors
"""The Ukrainian rows of pos_next only fill gaps: translations apply to the whole site, so no row may give a value
for a source text (with its context) that Frappe or ERPNext already translate. A POS-specific meaning of a common
word goes under the context "POS" instead."""

import csv
import unittest
from pathlib import Path

import erpnext
import frappe
from babel.messages.pofile import read_po

UK_CSV = Path(__file__).resolve().parent / "translations" / "uk.csv"


def standard_uk_keys():
	"""The keys (`source` or `source:context`, as Frappe builds them) that Frappe and ERPNext translate into Ukrainian."""
	keys = set()
	for app in (frappe, erpnext):
		with (Path(app.__file__).parent / "locale" / "uk.po").open("rb") as f:
			for m in read_po(f):
				if m.id and m.string and not m.fuzzy and isinstance(m.id, str):
					keys.add(m.id + (f":{m.context}" if m.context else ""))
	return keys


def uk_csv_keys():
	"""The keys of the rows of pos_next/translations/uk.csv."""
	with UK_CSV.open(encoding="utf-8", newline="") as f:
		rows = [r for r in csv.reader(f) if len(r) >= 2]
	return {r[0].replace("\\n", "\n") + (f":{r[2]}" if len(r) > 2 and r[2] else "") for r in rows}


class TestUkrainianRowsKeepTheStandard(unittest.TestCase):
	def test_no_row_overrides_a_standard_translation(self):
		standard = standard_uk_keys()
		self.assertGreater(len(standard), 1000)
		self.assertEqual(sorted(uk_csv_keys() & standard), [])
