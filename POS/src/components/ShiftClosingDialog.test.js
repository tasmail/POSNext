// @vitest-environment jsdom
// A failed EOD print after a shift close does not block: the dialog shows the done state with
// "Back to the cash screen", says the report can be printed later and offers the report on screen.
import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { defineComponent, h, ref } from "vue"

const translate = (text) => text
beforeEach(() => {
	globalThis.__ = translate
})

vi.mock("frappe-ui", () => {
	const passthrough = (name) =>
		defineComponent({
			name,
			emits: ["click"],
			setup(_props, { slots, attrs, emit }) {
				return () =>
					h("div", { ...attrs, onClick: () => emit("click") }, [
						slots["body-content"]?.(),
						slots.default?.(),
						slots.actions?.(),
					])
			},
		})
	return {
		Dialog: passthrough("Dialog"),
		Button: passthrough("Button"),
		FeatherIcon: passthrough("FeatherIcon"),
		Input: passthrough("Input"),
	}
})

const submit = vi.fn().mockResolvedValue({ name: "POS-CLO-1" })
vi.mock("../composables/useShift", () => ({
	shiftState: {},
	useShift: () => ({
		getClosingShiftData: {
			loading: false,
			submit: async () => ({
				payment_reconciliation: [],
				pos_transactions: [],
			}),
		},
		submitClosingShift: { loading: false, data: null, submit },
	}),
}))
vi.mock("../composables/useFormatters", () => ({
	useFormatters: () => ({
		formatCurrency: String,
		formatQuantity: String,
		formatDateTime: String,
		formatTime: String,
	}),
}))
const showWarning = vi.fn()
vi.mock("../composables/useToast", () => ({
	useToast: () => ({ showSuccess: vi.fn(), showWarning }),
}))
vi.mock("pinia", () => ({ storeToRefs: (store) => store }))
vi.mock("../stores/posSettings", () => ({
	usePOSSettingsStore: () => ({
		hideExpectedAmount: ref(false),
		reloadSettings: async () => {},
	}),
}))
vi.mock("../stores/posShift", () => ({ usePOSShiftStore: () => ({}) }))
vi.mock("./common/TranslatedHTML.vue", () => ({
	default: defineComponent({ render: () => null }),
}))
// The silent print under printEODReport fails.
vi.mock("../utils/printInvoice", () => ({
	silentPrintDoc: vi
		.fn()
		.mockRejectedValue(new Error("QZ Tray is not running")),
}))

const { default: ShiftClosingDialog } = await import("./ShiftClosingDialog.vue")

describe("ShiftClosingDialog after a failed EOD print", () => {
	it("shows the done state and offers the report on screen", async () => {
		const wrapper = mount(ShiftClosingDialog, {
			props: { modelValue: false, openingShift: "POS-OPE-1" },
			global: { mocks: { __: translate } },
		})
		await wrapper.setProps({ modelValue: true })
		await flushPromises()

		const closeButton = wrapper
			.findAllComponents({ name: "Button" })
			.find((b) => b.text() === "Close Shift")
		await closeButton.trigger("click")
		await flushPromises()

		expect(submit).toHaveBeenCalled()
		expect(wrapper.emitted("shift-closed")).toBeUndefined()
		expect(wrapper.get('[data-testid="shift-close-done"]').text()).toBe(
			"Back to the cash screen",
		)
		expect(wrapper.get('[data-testid="eod-print-failed"]').text()).toBe(
			"The report did not print. You can print it later.",
		)
		expect(showWarning).toHaveBeenCalledWith(
			"The report did not print. You can print it later.",
		)

		const open = vi.spyOn(window, "open").mockReturnValue(null)
		await wrapper.get('[data-testid="eod-show-report"]').trigger("click")
		expect(open).toHaveBeenCalledWith(
			"/printview?doctype=POS+Closing+Shift&name=POS-CLO-1&format=POS+Next+EOD+Report",
			"_blank",
		)

		await wrapper.get('[data-testid="shift-close-done"]').trigger("click")
		expect(wrapper.emitted("shift-closed")).toHaveLength(1)
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([false])
	})
})
