import { guitarStudyHandler } from '../../../../lib/guitar-study-server.mjs'

export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: '4kb' } } }
export default guitarStudyHandler('analyze')
