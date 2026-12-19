// @vitest-environment jsdom
import { mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { defineComponent, h } from "vue"

const translate = (text, args = []) =>
	text.replace(/\{(\d+)\}/g, (_m, i) => String(args[Number(i)]))
beforeEach(() => {
	globalThis.__ = translate
})

const call = vi.fn()
vi.mock("@/utils/apiWrapper", () => ({ call: (...args) => call(...args) }))
vi.mock("@/utils/errorHandler", () => ({
	parseError: (error) => ({ message: error?.message || "error" }),
}))
// Plain stand-ins: the real ones need the whole of frappe-ui.
vi.mock("frappe-ui", () => ({
	Button: defineComponent({
		emits: ["click"],
		setup(_props, { slots, emit }) {
			return () => h("button", { onClick: () => emit("click") }, slots.default?.())
		},
	}),
	Dialog: defineComponent({
		props: { modelValue: Boolean },
		setup(props, { slots }) {
			return () =>
				props.modelValue ? h("div", [slots["body-content"]?.(), slots.actions?.()]) : null
		},
	}),
}))

const { setUaPrroConfig, xReportPrintUrl } = await import("@/utils/uaPrro")
const { default: UaPrroXReport } = await import("./UaPrroXReport.vue")
const mountButton = (profile) =>
	mount(UaPrroXReport, { props: { posProfile: profile }, global: { mocks: { __: translate } } })

describe("X-report button of the cash screen", () => {
	it("is hidden for a profile without ua_prro", () => {
		setUaPrroConfig("Plain", null)
		expect(mountButton("Plain").find('[data-testid="ua-prro-x-report"]').exists()).toBe(false)
	})

	it("is shown for an automatic profile and shows the figures of the own shift", async () => {
		setUaPrroConfig("Shop", { auto: true, cash_step: "0.10" })
		call.mockResolvedValue({
			shift: "PRRO-SHIFT-1",
			moment: "19.12.2026 10:00:00",
			fiscal: { sales: "112.40", sales_count: 2, returns: "12.40", returns_count: 1, service_input: "0.00", service_output: "0.00" },
			cash: "100.00",
			message: "Not a fiscal document",
		})
		const wrapper = mountButton("Shop")
		await wrapper.find('[data-testid="ua-prro-x-report"]').trigger("click")
		await new Promise((resolve) => setTimeout(resolve))
		expect(call).toHaveBeenCalledWith("ua_prro.prro.api.x_report_for_me", { pos_profile: "Shop" })
		const figures = wrapper.find('[data-testid="ua-prro-x-report-figures"]').text()
		expect(figures).toContain("Sales (2)")
		expect(figures).toContain("112.40")
		expect(figures).toContain("100.00")
	})

	it("prints the Print Format of the shift", () => {
		expect(xReportPrintUrl("PRRO-SHIFT-1")).toBe(
			"/printview?doctype=PRRO+Shift&name=PRRO-SHIFT-1&format=PRRO+X-Report",
		)
	})
})
