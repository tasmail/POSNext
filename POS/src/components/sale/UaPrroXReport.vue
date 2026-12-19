<template>
	<Dialog v-model="xReportOpen" :options="{ title: __('X-report'), size: 'md' }">
		<template #body-content>
			<div v-if="loading" class="text-sm text-gray-600">{{ __("Loading...") }}</div>
			<div v-else-if="error" class="text-sm text-red-700" role="alert">{{ error }}</div>
			<div v-else-if="report" class="flex flex-col gap-2 text-sm" data-testid="ua-prro-x-report-figures">
				<div class="text-gray-600">{{ report.moment }}</div>
				<div v-for="row in rows" :key="row.label" class="flex justify-between">
					<span>{{ row.label }}</span>
					<span class="font-mono font-semibold">{{ row.value }}</span>
				</div>
				<p class="text-xs text-gray-500">{{ report.message }}</p>
			</div>
		</template>
		<template #actions>
			<Button v-if="report" variant="solid" class="w-full" @click="print">{{ __("Print") }}</Button>
		</template>
	</Dialog>
</template>

<script setup>
/**
 * PRRO (ua_prro): the X-report of the cashier's open fiscal shift, opened by `UaPrroXReportButton.vue` from the header
 * menu. The figures come from `ua_prro.prro.api.x_report_for_me`, the print is the Print Format "PRRO X-Report" of the
 * shift.
 */
import { Button, Dialog } from "frappe-ui"
import { computed, ref, watch } from "vue"
import { call } from "@/utils/apiWrapper"
import { parseError } from "@/utils/errorHandler"
import { xReportOpen, xReportPrintUrl } from "@/utils/uaPrro"

const props = defineProps({ posProfile: { type: String, default: "" } })

const loading = ref(false)
const error = ref("")
const report = ref(null)

const rows = computed(() => {
	const fiscal = report.value?.fiscal || {}
	return [
		{ label: __("Sales ({0})", [fiscal.sales_count ?? 0]), value: fiscal.sales },
		{ label: __("Returns ({0})", [fiscal.returns_count ?? 0]), value: fiscal.returns },
		{ label: __("Service deposit"), value: fiscal.service_input },
		{ label: __("Service withdrawal"), value: fiscal.service_output },
		{ label: __("Cash in the register"), value: report.value?.cash },
	]
})

watch(xReportOpen, async (open) => {
	if (!open) return
	loading.value = true
	error.value = ""
	report.value = null
	try {
		report.value = await call("ua_prro.prro.api.x_report_for_me", { pos_profile: props.posProfile })
	} catch (e) {
		error.value = parseError(e).message
	} finally {
		loading.value = false
	}
})

function print() {
	window.open(xReportPrintUrl(report.value.shift), "_blank")
}
</script>
