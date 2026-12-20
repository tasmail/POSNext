<template>
	<div
		:class="[
			'rounded-lg border p-3 md:p-4 text-sm flex flex-col gap-2',
			block.ok ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300',
		]"
		:role="block.ok ? 'status' : 'alert'"
		data-testid="ua-prro-z-report"
	>
		<div class="font-semibold">{{ __("Z-report") }}</div>
		<p :class="block.ok ? 'text-green-800' : 'text-red-800'" class="whitespace-pre-line break-words">
			{{ block.message }}
		</p>
		<template v-if="z">
			<div v-if="z.fiscal_number" class="flex justify-between">
				<span>{{ __("Fiscal number") }}</span>
				<span class="font-mono font-semibold">{{ z.fiscal_number }}</span>
			</div>
			<div v-for="row in rows" :key="row.label" class="flex justify-between">
				<span>{{ row.label }}</span>
				<span class="font-mono font-semibold">{{ row.value }}</span>
			</div>
			<p v-if="z.is_fake" class="text-xs text-gray-500">
				{{ __("Test receipt, not sent to the tax service") }}
			</p>
			<Button variant="subtle" class="self-start" @click="print">{{ __("Print Z-report") }}</Button>
		</template>
	</div>
</template>

<script setup>
/**
 * PRRO (ua_prro): the fiscal shift closed together with the POS shift. `block` is the `ua_prro` block of the answer of
 * `submit_closing_shift`: { shift, ok, message, z_report: { document, fiscal_number, is_fake, fiscal }, unfiscalized }.
 * A failed fiscal close (ok false) shows only the message: the PRRO shift stays open and is closed on its form.
 */
import { Button } from "frappe-ui"
import { computed } from "vue"
import { zReportPrintUrl } from "@/utils/uaPrro"

const props = defineProps({ block: { type: Object, required: true } })

const z = computed(() => props.block.z_report)

const rows = computed(() => {
	const fiscal = z.value?.fiscal || {}
	return [
		{ label: __("Sales ({0})", [fiscal.sales_count ?? 0]), value: fiscal.sales },
		{ label: __("Returns ({0})", [fiscal.returns_count ?? 0]), value: fiscal.returns },
		{ label: __("Service deposit"), value: fiscal.service_input },
		{ label: __("Service withdrawal"), value: fiscal.service_output },
	]
})

function print() {
	window.open(zReportPrintUrl(z.value.document), "_blank")
}
</script>
