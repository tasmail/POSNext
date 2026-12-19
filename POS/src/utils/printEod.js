import { silentPrintDoc } from "./printInvoice";

const EOD_PRINT_FORMAT = "POS Next EOD Report";

export async function printEODReport(closingShiftName) {
	await silentPrintDoc("POS Closing Shift", closingShiftName, EOD_PRINT_FORMAT);
}

// The stock print view of the report, for the screen when the silent print fails.
export function eodReportUrl(closingShiftName) {
	const params = new URLSearchParams({
		doctype: "POS Closing Shift",
		name: closingShiftName,
		format: EOD_PRINT_FORMAT,
	});
	return `/printview?${params}`;
}
