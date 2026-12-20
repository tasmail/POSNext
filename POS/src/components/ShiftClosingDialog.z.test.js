// @vitest-environment jsdom
// PRRO (ua_prro): the answer of a shift close carries the block `ua_prro` of the fiscal shift closed with it. The dialog
// stays in the done state with the Z-report figures and its print; a failed fiscal close shows why the PRRO shift is
// still open.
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

const submit = vi.fn()
vi.mock("../composables/useShift", () => ({
	shiftState: {},
	useShift: () => ({
		getClosingShiftData: {
			loading: false,
			submit: async () => ({ payment_reconciliation: [], pos_transactions: [] }),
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
vi.mock("../composables/useToast", () => ({
	useToast: () => ({ showSuccess: vi.fn(), showWarning: vi.fn() }),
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
// The EOD report prints.
vi.mock("../utils/printInvoice", () => ({ silentPrintDoc: vi.fn().mockResolvedValue(undefined) }))

const { default: ShiftClosingDialog } = await import("./ShiftClosingDialog.vue")

async function closeShift(answer) {
	submit.mockResolvedValueOnce(answer)
	const wrapper = mount(ShiftClosingDialog, {
		props: { modelValue: false, openingShift: "POS-OPE-1" },
		global: { mocks: { __: translate } },
	})
	await wrapper.setProps({ modelValue: true })
	await flushPromises()
	const button = (text) => wrapper.findAllComponents({ name: "Button" }).find((b) => b.text() === text)
	await button("Close Shift").trigger("click")
	await flushPromises()
	return { wrapper, button }
}

describe("ShiftClosingDialog with the PRRO shift", () => {
	it("shows the Z-report of the closed fiscal shift and prints it", async () => {
		const { wrapper, button } = await closeShift({
			name: "POS-CLO-1",
			status: "success",
			ua_prro: {
				shift: "PRRO-SH-2026-00001",
				ok: true,
				message: "PRRO shift PRRO-SH-2026-00001 is closed and its Z-report is registered",
				z_report: {
					document: "PRRO-Z-2026-00001",
					fiscal_number: "123456",
					is_fake: true,
					fiscal: {
						sales: "12.30",
						sales_count: 1,
						returns: "0.00",
						returns_count: 0,
						service_input: "0.00",
						service_output: "0.00",
					},
				},
			},
		})
		// The done state stays open for the Z-report although the expected amounts are shown.
		expect(wrapper.emitted("shift-closed")).toBeUndefined()
		const z = wrapper.find('[data-testid="ua-prro-z-report"]')
		expect(z.exists()).toBe(true)
		expect(z.text()).toContain("is closed and its Z-report is registered")
		expect(z.text()).toContain("123456")
		expect(z.text()).toContain("12.30")
		expect(z.text()).toContain("Test receipt, not sent to the tax service")

		const open = vi.spyOn(window, "open").mockReturnValue(null)
		await button("Print Z-report").trigger("click")
		expect(open).toHaveBeenCalledWith(
			"/printview?doctype=PRRO+Document&name=PRRO-Z-2026-00001&format=PRRO+Z-Report",
			"_blank",
		)

		await button("Back to the cash screen").trigger("click")
		expect(wrapper.emitted("shift-closed")).toHaveLength(1)
		expect(wrapper.find('[data-testid="ua-prro-z-report"]').exists()).toBe(false)
	})

	it("says that the PRRO shift stays open when the fiscal close failed", async () => {
		const { wrapper, button } = await closeShift({
			name: "POS-CLO-2",
			status: "success",
			ua_prro: {
				shift: "PRRO-SH-2026-00002",
				ok: false,
				message:
					"The POS shift is closed but PRRO shift PRRO-SH-2026-00002 stays open: no answer. Close it on the PRRO Shift form",
				z_report: null,
			},
		})
		const z = wrapper.find('[data-testid="ua-prro-z-report"]')
		expect(z.attributes("role")).toBe("alert")
		expect(z.text()).toContain("stays open: no answer")
		expect(button("Print Z-report")).toBeUndefined()
		expect(button("Back to the cash screen")).toBeDefined()
	})

	it("closes at once without the block, as before", async () => {
		const { wrapper } = await closeShift({ name: "POS-CLO-3", status: "success" })
		expect(wrapper.find('[data-testid="ua-prro-z-report"]').exists()).toBe(false)
		expect(wrapper.emitted("shift-closed")).toHaveLength(1)
	})
})
