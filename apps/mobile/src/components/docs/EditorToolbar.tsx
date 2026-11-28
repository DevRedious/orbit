import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View } from 'react-native'

import { blockLabel, type EditorCommand, type FormatState, type InlineStyle } from '../../data/page-editor'
import { useTheme } from '../../theme'
import { Icon, type IconName, Text } from '../../ui'

// `label`: a `docs:mobile.toolbar` key
const STYLE_BUTTONS = [
  { style: 'bold', glyph: 'B', label: 'bold', className: 'font-noto-bold' },
  { style: 'italic', glyph: 'I', label: 'italic', className: 'italic' },
  { style: 'underline', glyph: 'U', label: 'underline', className: 'underline' },
  { style: 'strike', glyph: 'S', label: 'strikethrough', className: 'line-through' },
] as const satisfies readonly { style: InlineStyle; glyph: string; label: string; className: string }[]

/**
 * The page editor's formatting bar, above the keyboard while the editor has focus: the block type, inline styles,
 * lists, indent, an image, undo and redo. Commands go to the editor in its web view.
 */
export function EditorToolbar({ format, onCommand, onBlockMenu, onImage }: { format: FormatState; onCommand: (command: EditorCommand) => void; onBlockMenu: () => void; onImage: () => void }) {
  const { colors } = useTheme()
  const { t } = useTranslation('docs')
  const block = format.block ? blockLabel(format.block) : t('mobile.toolbar.block')
  const listToggle = (kind: 'bullet' | 'numbered' | 'check') => onCommand({ type: 'block', kind: format.block === kind ? 'paragraph' : kind })
  return (
    <View className="border-t border-border bg-background">
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerClassName="items-center gap-0.5 px-2 py-1.5">
        <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.toolbar.blockType', { block })} onPress={onBlockMenu} className="flex-row items-center gap-1 h-9 px-2.5 rounded-md active:bg-muted">
          <Text className="text-[14px] font-noto-medium">{block}</Text>
          <Icon name="chevronDown" size={14} color={colors.mutedForeground} />
        </Pressable>
        <Divider />
        {STYLE_BUTTONS.map((item) => (
          <ToolButton key={item.style} label={t(`mobile.toolbar.${item.label}`)} active={format.styles[item.style]} onPress={() => onCommand({ type: 'style', style: item.style })}>
            <Text className={`text-[16px] ${item.className}`}>{item.glyph}</Text>
          </ToolButton>
        ))}
        <ToolButton label={t('turnInto.code')} active={format.styles.code} onPress={() => onCommand({ type: 'style', style: 'code' })} icon="code" />
        <Divider />
        <ToolButton label={t('turnInto.bulletedList')} active={format.block === 'bullet'} onPress={() => listToggle('bullet')} icon="list" />
        <ToolButton label={t('turnInto.numberedList')} active={format.block === 'numbered'} onPress={() => listToggle('numbered')}>
          <Text className="text-[14px] font-noto-medium">1.</Text>
        </ToolButton>
        <ToolButton label={t('turnInto.todoList')} active={format.block === 'check'} onPress={() => listToggle('check')} icon="checkCircle" />
        <ToolButton label={t('mobile.toolbar.outdent')} disabled={!format.canOutdent} onPress={() => onCommand({ type: 'outdent' })} icon="chevronLeft" />
        <ToolButton label={t('mobile.toolbar.indent')} disabled={!format.canIndent} onPress={() => onCommand({ type: 'indent' })} icon="chevronRight" />
        <Divider />
        <ToolButton label={t('mobile.toolbar.addImage')} onPress={onImage} icon="sticker" />
        <ToolButton label={t('mobile.toolbar.addDivider')} onPress={() => onCommand({ type: 'divider' })} icon="minus" />
        <ToolButton label={t('mobile.toolbar.undo')} onPress={() => onCommand({ type: 'undo' })} icon="rotateLeft" />
        <ToolButton label={t('mobile.toolbar.redo')} onPress={() => onCommand({ type: 'redo' })} icon="rotateLeft" mirrored />
        <ToolButton label={t('mobile.toolbar.hideKeyboard')} onPress={() => onCommand({ type: 'blur' })} icon="keyboard" />
      </ScrollView>
    </View>
  )
}

function Divider() {
  return <View className="w-px h-5 mx-1 bg-border" />
}

function ToolButton({ label, icon, mirrored, active, disabled, onPress, children }: { label: string; icon?: IconName; mirrored?: boolean; active?: boolean; disabled?: boolean; onPress: () => void; children?: React.ReactNode }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`size-9 items-center justify-center rounded-md active:bg-muted ${active ? 'bg-muted' : ''} ${disabled ? 'opacity-40' : ''}`}
    >
      {icon ? (
        <View style={mirrored ? { transform: [{ scaleX: -1 }] } : undefined}>
          <Icon name={icon} size={18} color={active ? colors.primary : colors.foreground} />
        </View>
      ) : (
        children
      )}
    </Pressable>
  )
}
