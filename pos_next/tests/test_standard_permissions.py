"""The Custom DocPerm fixture holds rows of the two POS roles only. Frappe reads the custom rows of a
DocType instead of its standard ones, so the standard roles must be copied next to them."""

import frappe
from frappe.tests import IntegrationTestCase

from pos_next.install import POS_ROLES, keep_standard_permissions


def _roles(doctype):
	return set(frappe.get_all("Custom DocPerm", filters={"parent": doctype}, pluck="role"))


def _standard_roles(doctype):
	return set(frappe.get_all("DocPerm", filters={"parent": doctype}, pluck="role"))


class TestStandardPermissionsAreKept(IntegrationTestCase):
	def test_the_site_keeps_the_standard_roles_of_every_doctype_of_the_fixture(self):
		for doctype in ("Sales Invoice", "Account", "Customer", "Item", "Payment Entry", "Journal Entry"):
			self.assertTrue(_standard_roles(doctype) <= _roles(doctype), doctype)
			self.assertTrue(set(POS_ROLES) & _roles(doctype), doctype)
		frappe.clear_cache(doctype="Sales Invoice")
		self.assertIn("Accounts User", {perm.role for perm in frappe.get_meta("Sales Invoice").permissions})

	def test_a_site_where_the_fixture_replaced_them_is_repaired_once(self):
		frappe.db.delete("Custom DocPerm", {"parent": "Sales Invoice", "role": ("not in", POS_ROLES)})
		self.assertFalse(_standard_roles("Sales Invoice") & _roles("Sales Invoice"))

		keep_standard_permissions()
		rows = frappe.db.count("Custom DocPerm", {"parent": "Sales Invoice"})
		keep_standard_permissions()

		self.assertTrue(_standard_roles("Sales Invoice") <= _roles("Sales Invoice"))
		self.assertEqual(frappe.db.count("Custom DocPerm", {"parent": "Sales Invoice"}), rows)
		self.assertEqual(
			frappe.db.count("Custom DocPerm", {"parent": "Sales Invoice", "role": ("not in", POS_ROLES)}),
			frappe.db.count("DocPerm", {"parent": "Sales Invoice", "role": ("not in", POS_ROLES)}),
		)

	def test_permissions_customized_on_purpose_are_left_alone(self):
		frappe.db.delete("Custom DocPerm", {"parent": "Territory", "role": ("not in", POS_ROLES)})
		frappe.get_doc(
			{"doctype": "Custom DocPerm", "parent": "Territory", "role": "Auditor", "read": 1}
		).insert(ignore_permissions=True)

		keep_standard_permissions()

		self.assertEqual(_roles("Territory") - set(POS_ROLES), {"Auditor"})
