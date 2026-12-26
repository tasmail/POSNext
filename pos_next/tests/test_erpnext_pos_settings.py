"""ERPNext 16 keeps the invoice type of its POS in its own single `POS Settings`, which the DocType of this
app replaces: the value ERPNext reads must still be readable, or no POS Invoice validates on the site."""

import frappe
from frappe.tests import IntegrationTestCase


class TestErpnextReadsItsPosSettings(IntegrationTestCase):
	def test_the_invoice_type_of_erpnext_is_readable(self):
		frappe.db.set_single_value("POS Settings", "invoice_type", "Sales Invoice")
		self.assertEqual(
			frappe.db.get_single_value("POS Settings", "invoice_type", cache=False), "Sales Invoice"
		)

	def test_a_pos_invoice_follows_the_invoice_type(self):
		frappe.db.set_single_value("POS Settings", "invoice_type", "POS Invoice")
		invoice = frappe.new_doc("POS Invoice")
		invoice.validate_is_pos_using_sales_invoice()
		self.assertEqual(invoice.invoice_type_in_pos, "POS Invoice")
