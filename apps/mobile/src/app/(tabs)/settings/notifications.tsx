import i18next from 'i18next'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, Linking, Platform, View } from 'react-native'

import { ACCOUNT_NAV, Badge, Note, RowIcon, RowText, SettingsCard, SettingsRow, SettingsShell, Toggle } from '../../../components/settings/Shell'
import { NOTIFICATION_CHOICES } from '../../../data/account-api'
import { shortDate } from '../../../data/format'
import { useApnsDevices, useFcmDevices, useNotificationPrefs, usePushDevices, useRemovePushDevice, useSaveNotificationPrefs, useSendTestPush } from '../../../hooks/account'
import { problemMessage } from '../../../i18n/problem'
import { type ThisDevice as ThisDeviceState, useRemovePhoneDevice, useThisDevice, useTurnOnPush } from '../../../push'
import { useIsGuest } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { Button, Text } from '../../../ui'

/**
 * The web's Notifications page. This device turns on notifications for this phone (APNs on iOS, FCM on Android); Devices
 * lists the browsers and the phones that get them, from the server. Other devices (how long this browser window waits) and
 * Sounds (this browser's notification sounds) are settings of a browser, kept in its storage, so the app leaves them out.
 */
/** An API error in the UI language, or the error's own text. */
const failure = (error: unknown) => problemMessage(error, errorMessage(error))

export default function NotificationsScreen() {
  const { t } = useTranslation(['settings', 'common'])
  const prefs = useNotificationPrefs()
  const save = useSaveNotificationPrefs()
  const current = prefs.data
  // a guest has only chat: no task or page rows
  const guest = useIsGuest()
  const choices = NOTIFICATION_CHOICES.filter((choice) => !guest || choice.chat)
  const devices = usePushDevices()
  const apns = useApnsDevices()
  const fcm = useFcmDevices()
  const here = useThisDevice({ refresh: true })

  return (
    <SettingsShell title="Account settings" nav={ACCOUNT_NAV} onRefresh={() => Promise.all([prefs.refetch(), devices.refetch(), apns.refetch(), fcm.refetch(), here.refetch()])}>
      <SettingsCard title={t('notifications.thisDevice.title')} description={t('notifications.thisDevice.description')}>
        <ThisDevice />
      </SettingsCard>
      <SettingsCard title={t('notifications.devices')} flush>
        <Devices />
      </SettingsCard>
      <SettingsCard title={t('notifications.notifyAbout.title')} description={t('notifications.notifyAbout.description')}>
        {!current ? (
          prefs.isError ? (
            <View className="gap-2 items-start">
              <Note error>{t('notifications.preferencesFailed')}</Note>
              <Button label={t('common:retry')} variant="ghost" onPress={() => void prefs.refetch()} />
            </View>
          ) : (
            <Note loading>{t('loading')}</Note>
          )
        ) : (
          <View className="gap-4">
            <View>
              {choices.map(({ field, label }, index) => (
                <View key={field} className={`flex-row items-center justify-between gap-4 border-border ${index === 0 ? 'pt-0 border-t-0' : 'pt-3 border-t'} ${index === choices.length - 1 ? 'pb-0' : 'pb-3'}`}>
                  <Text className="font-noto-medium text-[14px] flex-1">{label}</Text>
                  <Toggle label={label} value={current[field] ?? true} onChange={(checked) => save.mutate({ ...current, [field]: checked })} />
                </View>
              ))}
            </View>
            <Text className="text-[12px] text-muted-foreground">{t('notifications.doNotDisturb')}</Text>
            {save.isError ? <Note error>{`${t('notifications.mobile.saveFailed')} ${failure(save.error)}`}</Note> : null}
          </View>
        )}
      </SettingsCard>
    </SettingsShell>
  )
}

const PARAGRAPH = 'text-[14px] leading-[21px] text-muted-foreground'

const android = Platform.OS === 'android'

/** What this phone's state means, in the UI language. */
function stateText(state: Exclude<ThisDeviceState['state'], 'unsupported'>): string {
  switch (state) {
    case 'on': return i18next.t('settings:notifications.on')
    case 'off': return i18next.t('settings:notifications.off')
    case 'denied': return i18next.t(android ? 'settings:notifications.mobile.deniedAndroid' : 'settings:notifications.mobile.deniedIos')
    case 'not_configured': return i18next.t(android ? 'settings:notifications.mobile.notConfiguredAndroid' : 'settings:notifications.mobile.notConfiguredIos')
  }
}

/** Whether this phone gets notifications, with the button that changes it, as the web's This device. */
function ThisDevice() {
  const { t } = useTranslation(['settings', 'common'])
  const device = useThisDevice({ refresh: true })
  const turnOn = useTurnOnPush()
  const test = useSendTestPush()
  const [sent, setSent] = useState<string | null>(null)
  const refetch = device.refetch

  // back from iOS Settings: the permission may have changed
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refetch()
    })
    return () => subscription.remove()
  }, [refetch])

  const state = device.data
  if (!state) {
    if (device.isError) {
      return (
        <View className="gap-2 items-start">
          <Note error>{`${t('notifications.mobile.checkFailed')} ${failure(device.error)}`}</Note>
          <Button label={t('common:retry')} variant="ghost" onPress={() => void device.refetch()} />
        </View>
      )
    }
    return <Note>{t('notifications.checking')}</Note>
  }
  if (state.state === 'unsupported') {
    return (
      <Text className={PARAGRAPH}>
        {state.reason === 'expo-go'
          ? android
            ? t('notifications.mobile.expoGoAndroid')
            : t('notifications.mobile.expoGoIos')
          : t('notifications.mobile.unsupportedPlatform')}
      </Text>
    )
  }

  const sendTest = () =>
    test.mutate(undefined, {
      onSuccess: (count) => setSent(t('notifications.mobile.testSent', { count })),
      onError: (error) => setSent(`${t('notifications.mobile.testFailed')} ${failure(error)}`),
    })

  return (
    <View className="gap-3">
      <Text className={PARAGRAPH}>{stateText(state.state)}</Text>
      <View className="flex-row flex-wrap items-center gap-2">
        {state.state === 'off' ? <Button label={t('notifications.turnOn')} loading={turnOn.isPending} onPress={() => turnOn.mutate()} /> : null}
        {state.state === 'denied' ? <Button label={t('notifications.mobile.openSettings')} variant="outline" onPress={() => void Linking.openSettings()} /> : null}
        {state.state === 'on' ? <Button label={t('notifications.sendTest')} variant="outline" loading={test.isPending} onPress={sendTest} /> : null}
      </View>
      {turnOn.isError ? <Note error>{`${t('notifications.mobile.enableFailed')} ${failure(turnOn.error)}`}</Note> : null}
      {sent ? <Note error={test.isError}>{sent}</Note> : null}
    </View>
  )
}

/** The web's Devices card: the browsers and the phones that get notifications, each with Remove. */
function Devices() {
  const { t } = useTranslation(['settings', 'common'])
  const browsers = usePushDevices()
  const apns = useApnsDevices()
  const fcm = useFcmDevices()
  const here = useThisDevice()
  const removeBrowser = useRemovePushDevice()
  const removePhone = useRemovePhoneDevice()
  const hereId = here.data?.state === 'on' ? here.data.deviceId : null
  const list = [
    ...(apns.data ?? []).map((device) => ({ ...device, mobile: true, remove: () => removePhone.mutate({ kind: 'apns', id: device.id }) })),
    ...(fcm.data ?? []).map((device) => ({ ...device, mobile: true, remove: () => removePhone.mutate({ kind: 'fcm', id: device.id }) })),
    ...(browsers.data ?? []).map((device) => ({ ...device, mobile: /Android|iOS|iPadOS/.test(device.label), remove: () => removeBrowser.mutate(device.id) })),
  ]
  const pending = browsers.isPending || apns.isPending || fcm.isPending
  const failed = browsers.isError || apns.isError || fcm.isError
  const removeError = removeBrowser.error ?? removePhone.error
  return (
    <>
      {pending ? <SettingsRow first><Note loading>{t('notifications.devicesLoading')}</Note></SettingsRow> : null}
      {failed ? (
        <SettingsRow first>
          <Note error>{t('notifications.devicesFailed')}</Note>
          <Button label={t('common:retry')} variant="ghost" onPress={() => void Promise.all([browsers.refetch(), apns.refetch(), fcm.refetch()])} />
        </SettingsRow>
      ) : null}
      {!pending && !failed && list.length === 0 ? (
        <SettingsRow first>
          <Text className="flex-1 text-[14px] leading-[21px] text-muted-foreground">{t('notifications.noDevices')}</Text>
        </SettingsRow>
      ) : null}
      {!pending && !failed
        ? list.map((device, index) => (
            <SettingsRow key={device.id} first={index === 0}>
              <RowIcon icon={device.mobile ? 'mobile' : 'monitor'} />
              <RowText title={device.label} subtitle={t('notifications.added', { date: shortDate(device.created_at) })} badges={device.id === hereId ? <Badge label={t('notifications.thisDeviceBadge')} /> : undefined} />
              <Button label={t('remove')} variant="ghost" disabled={removeBrowser.isPending || removePhone.isPending} onPress={device.remove} />
            </SettingsRow>
          ))
        : null}
      {removeError ? <SettingsRow><Note error>{`${t('notifications.mobile.removeFailed')} ${failure(removeError)}`}</Note></SettingsRow> : null}
    </>
  )
}
