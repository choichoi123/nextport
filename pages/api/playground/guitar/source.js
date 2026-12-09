import { guitarStudyHandler } from '../../../../lib/guitar-study-server.mjs'

export const config = { api: { bodyParser: { sizeLimit: '4kb' } } }
export default guitarStudyHandler('source')
