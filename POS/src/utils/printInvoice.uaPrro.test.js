// @vitest-environment jsdom
// A sale that ua_prro fiscalized prints its fiscal receipt (the PRRO Document); any other invoice prints as before.
import { beforeEach, describe, expect, it, vi } from "vitest"

beforeEach(() => {
	globalThis.__ = (text) => text
})

const call = vi.fn()
const qzPrint = vi.fn().mockResolvedValue(true)
vi.mock("@/utils/apiWrapper", () => ({ call: (...args) => call(...args) }))
vi.mock("@/utils/qzTray", () => ({ printHTML: (...args) => qzPrint(...args) }))
vi.mock("@/utils/offline/offlineReceiptCache", () => ({ getOfflineReceiptPayload: vi.fn() }))
vi.mock("@/utils/offline/sync", () => ({ getOfflineInvoiceByOfflineId: vi.fn() }))
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: {} }))
vi.mock("@/stores/posSettings", () => ({ usePOSSettingsStore: () => ({ settings: {} }) }))
vi.mock("@/utils/errorHandler", () => ({ parseError: (e) => ({ message: String(e) }) }))

const { printInvoice, printInvoiceByName, silentPrintInvoice } = await import("./printInvoice")
const { setUaPrroConfig } = await import("./uaPrro")

const fiscalized = {
	name: "SINV-1",
	items: [{}],
	ua_prro_status: "Accepted",
	ua_prro_document: "PRRO-DOC-1",
}

function openedUrl(open) {
	return new URL(open.mock.calls.at(-1)[0], "http://pos.test").searchParams
}

describe("printInvoice with ua_prro", () => {
	it("prints the fiscal receipt of a fiscalized sale, 80 mm by default", async () => {
		const open = vi.spyOn(window, "open").mockReturnValue({})
		await printInvoice(fiscalized, "POS Next Receipt")
		const params = openedUrl(open)
		expect(params.get("doctype")).toBe("PRRO Document")
		expect(params.get("name")).toBe("PRRO-DOC-1")
		expect(params.get("format")).toBe("PRRO Receipt 80mm")
	})

	it("takes the paper width from a fiscal receipt format of the profile", async () => {
		const open = vi.spyOn(window, "open").mockReturnValue({})
		await printInvoice(fiscalized, "PRRO Receipt 58mm")
		expect(openedUrl(open).get("format")).toBe("PRRO Receipt 58mm")
	})

	it("prints an invoice that is not fiscalized as before", async () => {
		const open = vi.spyOn(window, "open").mockReturnValue({})
		const invoice = { ...fiscalized, ua_prro_status: "Failed" }
		await printInvoice(invoice, "PRRO Receipt 58mm")
		const params = openedUrl(open)
		expect(params.get("doctype")).toBe("Sales Invoice")
		expect(params.get("name")).toBe("SINV-1")
		expect(params.get("format")).toBe("POS Next Receipt")
	})

	it("reads a history row without the fiscal fields before printing", async () => {
		setUaPrroConfig("Shop", { auto: true, cash_step: "0.10" })
		call.mockResolvedValue(fiscalized)
		const open = vi.spyOn(window, "open").mockReturnValue({})
		await printInvoice({ name: "SINV-1", items: [{}] })
		expect(call).toHaveBeenCalledWith("pos_next.api.invoices.get_invoice", { invoice_name: "SINV-1" })
		const params = openedUrl(open)
		expect(params.get("doctype")).toBe("PRRO Document")
		expect(params.get("name")).toBe("PRRO-DOC-1")
	})

	it("prints by name the fiscal receipt even when the print format is known", async () => {
		setUaPrroConfig("Shop", { auto: true, cash_step: "0.10" })
		call.mockResolvedValue(fiscalized)
		const open = vi.spyOn(window, "open").mockReturnValue({})
		await printInvoiceByName("SINV-1", "POS Next Receipt")
		const params = openedUrl(open)
		expect(params.get("doctype")).toBe("PRRO Document")
		expect(params.get("name")).toBe("PRRO-DOC-1")
	})

	it("silent print sends the fiscal receipt for an automatic profile", async () => {
		setUaPrroConfig("Shop", { auto: true, cash_step: "0.10" })
		call.mockImplementation(async (method) =>
			method === "pos_next.api.invoices.get_invoice" ? fiscalized : { html: "<p>receipt</p>" },
		)
		await silentPrintInvoice("SINV-1")
		expect(call).toHaveBeenCalledWith("frappe.www.printview.get_html_and_style", {
			doc: "PRRO Document",
			name: "PRRO-DOC-1",
			print_format: "PRRO Receipt 80mm",
			no_letterhead: 1,
		})
		expect(qzPrint).toHaveBeenCalled()
	})
})
