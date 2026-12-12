import { guitarComparisonHandler } from '../../../../lib/guitar-comparison-server.mjs'

export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: '2mb' } } }
export default guitarComparisonHandler()
