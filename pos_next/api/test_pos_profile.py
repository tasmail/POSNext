import unittest
from unittest.mock import MagicMock, patch

import frappe

from pos_next.api import pos_profile

# The function itself, without the argument check of the whitelist (it needs a site).
get_receivable_accounts = pos_profile.get_receivable_accounts.__wrapped__


def _db(*values):
	db = MagicMock()
	db.get_value.side_effect = list(values)
	return db


class TestReceivableAccounts(unittest.TestCase):
	@patch.object(pos_profile.frappe, "get_cached_value", return_value="Debtors - C")
	def test_lists_receivable_accounts_but_the_default(self, _cached):
		accounts = [frappe._dict(name="Debtors - C"), frappe._dict(name="Loans - C")]
		with (
			patch.object(pos_profile.frappe, "db", _db("Company C", "1")),
			patch.object(pos_profile.frappe, "get_all", return_value=accounts),
		):
			self.assertEqual(get_receivable_accounts("P"), [accounts[1]])

	def test_empty_without_credit_sales(self):
		with patch.object(pos_profile.frappe, "db", _db("Company C", None)):
			self.assertEqual(get_receivable_accounts("P"), [])
