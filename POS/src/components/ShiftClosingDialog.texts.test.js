// @vitest-environment jsdom
// The closing dialog shows its texts through the translation function and labels a difference of any payment
// mode without calling it cash (test_pos_closing_shift checks that every text has a Ukrainian translation).
import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { defineComponent, h, ref } from "vue"

const translate = (text) => `«${text}»`
beforeEach(() => {
	globalThis.__ = translate
})

vi.mock("frappe-ui", () => {
	const passthrough = (name) =>
		defineComponent({
			name,
			setup(_props, { slots, attrs }) {
				return () => h("div", attrs, [slots["body-content"]?.(), slots.default?.(), slots.actions?.()])
			},
		})
	return {
		Dialog: passthrough("Dialog"),
		Button: passthrough("Button"),
		FeatherIcon: passthrough("FeatherIcon"),
		Input: passthrough("Input"),
	}
})
vi.mock("../composables/useShift", () => ({
	shiftState: {},
	useShift: () => ({
		getClosingShiftData: {
			loading: false,
			submit: async () => ({
				payment_reconciliation: [{ mode_of_payment: "Картка", opening_amount: 0, expected_amount: 100, closing_amount: 90 }],
				pos_transactions: [],
			}),
		},
		submitClosingShift: { loading: false, data: null, submit: vi.fn() },
	}),
}))
vi.mock("../composables/useFormatters", () => ({
	useFormatters: () => ({ formatCurrency: String, formatQuantity: String, formatDateTime: String, formatTime: String }),
}))
vi.mock("../composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showWarning: vi.fn() }) }))
vi.mock("pinia", () => ({ storeToRefs: (store) => store }))
vi.mock("../stores/posSettings", () => ({
	usePOSSettingsStore: () => ({ hideExpectedAmount: ref(false), reloadSettings: async () => {} }),
}))
vi.mock("../stores/posShift", () => ({ usePOSShiftStore: () => ({}) }))
vi.mock("./common/TranslatedHTML.vue", () => ({ default: defineComponent({ render: () => null }) }))
vi.mock("../utils/printInvoice", () => ({ silentPrintDoc: vi.fn() }))

const { default: ShiftClosingDialog } = await import("./ShiftClosingDialog.vue")

describe("ShiftClosingDialog texts", () => {
	it("translates the reconciliation hint and calls a card difference a shortage, not cash", async () => {
		const wrapper = mount(ShiftClosingDialog, {
			props: { modelValue: false, openingShift: "POS-OPE-1" },
			global: { mocks: { __: translate } },
		})
		await wrapper.setProps({ modelValue: true })
		await flushPromises()

		const text = wrapper.text()
		expect(text).toContain("«Count your cash and enter actual amounts below»")
		expect(text).toContain("«Shortage»")
		expect(text).not.toContain("Cash Short")
	})
})
