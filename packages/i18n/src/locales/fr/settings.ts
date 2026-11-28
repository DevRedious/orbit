import type { Translation } from '../../types'
import type source from '../en/settings'
import account from './settings/account'
import content from './settings/content'
import customPages from './settings/customPages'
import mail from './settings/mail'
import orbitImport from './settings/orbitImport'
import roles from './settings/roles'
import taskFields from './settings/taskFields'
import team from './settings/team'
import webhooks from './settings/webhooks'
import workspace from './settings/workspace'

export default { ...workspace, ...team, ...account, ...content, ...roles, ...webhooks, ...mail, ...orbitImport, ...customPages, ...taskFields } satisfies Translation<typeof source>
