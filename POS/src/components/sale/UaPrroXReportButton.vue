<template>
	<button
		v-if="hasUaPrro(posProfile)"
		class="w-full text-start px-4 py-2.5 text-sm text-gray-700 hover:bg-blue-50 flex items-center gap-3 transition-colors"
		data-testid="ua-prro-x-report"
		@click="xReportOpen = true"
	>
		<svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
			<path
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="2"
				d="M9 17v-2m3 2v-4m3 4v-6M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z"
			/>
		</svg>
		<span>{{ __("X-report") }}</span>
	</button>
</template>

<script setup>
/** PRRO (ua_prro): the menu item that opens the X-report dialog (`UaPrroXReport.vue`, mounted outside the menu). */
import { hasUaPrro, xReportOpen } from "@/utils/uaPrro"

defineProps({ posProfile: { type: String, default: "" } })
</script>
