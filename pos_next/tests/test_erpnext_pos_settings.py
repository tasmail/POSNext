"""ERPNext 16 keeps the invoice type of its POS in its own single `POS Settings`, which the DocType of this
app replaces: the values ERPNext reads must still be readable, or no POS Invoice validates on the site."""

import frappe
from frappe.tests import IntegrationTestCase


class TestErpnextReadsItsPosSettings(IntegrationTestCase):
	def test_the_single_values_of_erpnext_are_readable(self):
		for fieldname in ("invoice_type", "post_change_gl_entries"):
			self.assertTrue(frappe.get_meta("POS Settings").has_field(fieldname))
			frappe.db.get_single_value("POS Settings", fieldname, cache=False)

	def test_a_pos_invoice_follows_the_invoice_type(self):
		frappe.db.set_single_value("POS Settings", "invoice_type", "POS Invoice")
		invoice = frappe.new_doc("POS Invoice")
		invoice.validate_is_pos_using_sales_invoice()
		self.assertEqual(invoice.invoice_type_in_pos, "POS Invoice")
