import type { Translation } from '../../types'
import type source from '../en/chat'
import composer from './chat/composer'
import conversation from './chat/conversation'
import dialogs from './chat/dialogs'
import messages from './chat/messages'
import mobile from './chat/mobile'
import panes from './chat/panes'
import sidebar from './chat/sidebar'
import thread from './chat/thread'
import views from './chat/views'
import webhooks from './chat/webhooks'

export default { composer, conversation, dialogs, messages, mobile, panes, sidebar, thread, views, webhooks } satisfies Translation<typeof source>
