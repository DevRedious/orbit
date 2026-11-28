import type { Translation } from '../../types'
import type source from '../en/shell'
import chrome from './shell/chrome'
import commands from './shell/commands'
import components from './shell/components'
import features from './shell/features'
import mobile from './shell/mobile'

export default { ...chrome, ...commands, ...components, ...features, ...mobile } satisfies Translation<typeof source>
