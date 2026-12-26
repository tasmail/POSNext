"""The change of a cash sale and the use of a POS Coupon, as ERPNext 16 books and this app counts them.

ERPNext 16 does not post change entries by default: the change comes off ONE payment row of the change
account, and it is posted as entries of its own when no row has that account. A POS Coupon is carried
in `posa_coupon_code` (`coupon_code` of ERPNext 16 is a link to its own Coupon Code)."""

import json

import frappe

from pos_next.api import invoices
from pos_next.tests.invoice_fixtures import build_invoice
from pos_next.tests.test_return_accounting import _AccountingBase

TOTAL, TENDERED = 20.0, 30.0  # 2 units at 10, the customer hands over 30


class TestTheChangeOfACashSale(_AccountingBase):
	def _cash(self, change_account=None):
		"""The account of the Cash mode; the profile gives its change from ``change_account`` (default: it)."""
		cash = frappe.db.get_value(
			"Mode of Payment Account", {"parent": "Cash", "company": self.profile.company}, "default_account"
		)
		frappe.db.set_value(
			"POS Profile", self.profile.name, "account_for_change_amount", change_account or cash
		)
		return cash

	def _sell_with_change(self, payments):
		data = build_invoice(self.profile, self.items, 1)
		data["items"][0].update(qty=2, rate=10.0, price_list_rate=10.0)
		data["payments"] = payments
		draft = invoices.update_invoice(json.dumps(data))
		invoices.submit_invoice(invoice=json.dumps(draft, default=str), data="{}")
		return frappe.get_doc("Sales Invoice", draft["name"])

	def _assert_paid_in_full(self, sale):
		self.assertEqual(sale.change_amount, TENDERED - TOTAL)
		self.assertEqual(sale.outstanding_amount, 0)
		self._assert_balanced(sale.name)
		self.assertAlmostEqual(self._ple_total(sale.name), 0, places=2)

	def test_the_change_comes_off_the_cash_row(self):
		cash = self._cash()

		sale = self._sell_with_change([{"mode_of_payment": "Cash", "amount": TENDERED}])

		self._assert_paid_in_full(sale)
		self.assertEqual(self._gl(sale.name)[cash], (TOTAL, 0))

	def test_a_change_account_other_than_the_cash_account_gets_the_change(self):
		cash = self._cash()
		change = frappe.get_doc(
			{
				"doctype": "Account",
				"account_name": "_PNXT Change " + frappe.generate_hash(length=6),
				"company": self.profile.company,
				"parent_account": frappe.db.get_value("Account", cash, "parent_account"),
				"account_type": "Cash",
			}
		).insert(ignore_permissions=True)
		self._cash(change.name)

		sale = self._sell_with_change([{"mode_of_payment": "Cash", "amount": TENDERED}])

		self.assertEqual(sale.account_for_change_amount, change.name)
		self._assert_paid_in_full(sale)
		gl = self._gl(sale.name)
		self.assertEqual(gl[cash], (TENDERED, 0))
		self.assertEqual(gl[change.name], (0, TENDERED - TOTAL))

	def test_two_modes_of_one_account_lose_the_change_once(self):
		cash = self._cash()
		if not frappe.db.exists("Mode of Payment", "_PNXT Cash 2"):
			frappe.get_doc(
				{
					"doctype": "Mode of Payment",
					"mode_of_payment": "_PNXT Cash 2",
					"type": "Cash",
					"enabled": 1,
					"accounts": [{"company": self.profile.company, "default_account": cash}],
				}
			).insert(ignore_permissions=True)
		profile = frappe.get_doc("POS Profile", self.profile.name)
		if not any(row.mode_of_payment == "_PNXT Cash 2" for row in profile.payments):
			profile.append("payments", {"mode_of_payment": "_PNXT Cash 2"})
			profile.save(ignore_permissions=True)

		sale = self._sell_with_change(
			[
				{"mode_of_payment": "Cash", "amount": TENDERED / 2},
				{"mode_of_payment": "_PNXT Cash 2", "amount": TENDERED / 2},
			]
		)

		self._assert_paid_in_full(sale)
		self.assertEqual(self._gl(sale.name)[cash], (TOTAL, 0))


class TestTheUseOfACoupon(_AccountingBase):
	def _coupon(self, **limits):
		code = "PNXT" + frappe.generate_hash(length=8).upper()  # a sale may commit: no name is reused
		return frappe.get_doc(
			{
				"doctype": "POS Coupon",
				"coupon_name": "_PNXT " + code,
				"coupon_code": code,
				"coupon_type": "Promotional",
				"company": self.profile.company,
				"discount_type": "Percentage",
				"discount_percentage": 5,
				"apply_on": "Grand Total",
				**limits,
			}
		).insert(ignore_permissions=True)

	def _cart(self, coupon):
		data = build_invoice(self.profile, self.items, 1)
		data["coupon_code"] = coupon.coupon_code
		return data

	def _used(self, coupon):
		return frappe.db.get_value("POS Coupon", coupon.name, "used") or 0

	def test_a_sale_saved_and_then_submitted_counts_the_use(self):
		coupon = self._coupon(maximum_use=1)

		draft = invoices.update_invoice(json.dumps(self._cart(coupon)))
		invoices.submit_invoice(invoice=json.dumps(draft, default=str), data="{}")

		self.assertEqual(self._used(coupon), 1)
		self.assertEqual(
			frappe.db.get_value("Sales Invoice", draft["name"], "posa_coupon_code"), coupon.coupon_code
		)
		with self.assertRaises(frappe.ValidationError):  # the only use is taken
			invoices.update_invoice(json.dumps(self._cart(coupon)))

	def test_a_whole_cart_submitted_at_once_counts_the_use(self):
		coupon = self._coupon(maximum_use=5)

		invoices.submit_invoice(invoice=json.dumps(self._cart(coupon)), data="{}")

		self.assertEqual(self._used(coupon), 1)

	def test_one_use_per_customer_refuses_the_second_sale(self):
		coupon = self._coupon(maximum_use=5, one_use=1)
		invoices.submit_invoice(invoice=json.dumps(self._cart(coupon)), data="{}")

		with self.assertRaises(frappe.ValidationError):
			invoices.submit_invoice(invoice=json.dumps(self._cart(coupon)), data="{}")
		self.assertEqual(self._used(coupon), 1)

	def test_a_coupon_field_sent_by_the_client_is_not_kept(self):
		data = build_invoice(self.profile, self.items, 1)
		data["posa_coupon_code"] = "NOTCHECKED"

		draft = invoices.update_invoice(json.dumps(data))

		self.assertFalse(frappe.db.get_value("Sales Invoice", draft["name"], "posa_coupon_code"))
