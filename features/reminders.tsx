import { useCallback, useEffect, useState } from 'react'
import { Platform, Text, View } from 'react-native'
import * as Notifications from 'expo-notifications'
import { Button, Card, Chips, Field, Notice, styles } from '@/components/ui'
import { useSession } from '@/lib/ledger'

const topics = ['Daily earnings entry', 'Daily expense entry', 'Weekly financial review', 'Monthly financial review',
  'Fuel expense tracking', 'Vehicle servicing', 'Insurance renewal', 'Savings target'] as const
const topicOptions = topics.map(topic => [topic, topic] as const)
const channel = 'financial-reminders'

export function Reminders() {
  const user = useSession(state => state.session?.user.id)
  const [items, setItems] = useState<Notifications.NotificationRequest[]>([])
  const [topic, setTopic] = useState<typeof topics[number]>(topics[0])
  const [frequency, setFrequency] = useState('Daily')
  const [time, setTime] = useState('19:00')
  const [day, setDay] = useState('1')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Notifications.NotificationRequest | null>(null)
  const refresh = useCallback(async () => {
    if (Platform.OS !== 'web') {
      const all = await Notifications.getAllScheduledNotificationsAsync()
      setItems(all.filter(item => item.content.data?.account === user))
    }
  }, [user])
  useEffect(() => { void refresh().catch(() => setMessage('We couldn’t load reminders.')) }, [refresh])
  if (Platform.OS === 'web') return <Notice>Reminders are available on Android and iOS.</Notice>
  async function schedule() {
    setMessage('')
    const parts = /^(\d{2}):(\d{2})$/.exec(time)
    const hour = Number(parts?.[1])
    const minute = Number(parts?.[2])
    const dayNumber = Number(day)
    if (!parts || hour > 23 || minute > 59 || (frequency !== 'Daily' && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > (frequency === 'Weekly' ? 7 : 28)))) {
      setMessage('Enter a 24-hour time and a valid day.')
      return
    }
    setBusy(true)
    try {
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(channel, {
        name: 'Financial reminders', importance: Notifications.AndroidImportance.DEFAULT,
      })
      const current = await Notifications.getPermissionsAsync()
      const permission = current.granted ? current : await Notifications.requestPermissionsAsync()
      if (!permission.granted) { setMessage('Enable notifications in your device settings to schedule reminders.'); return }
      const type = Notifications.SchedulableTriggerInputTypes
      const timing = { hour, minute, channelId: channel }
      const trigger: Notifications.SchedulableNotificationTriggerInput = frequency === 'Weekly'
        ? { ...timing, type: type.WEEKLY, weekday: dayNumber % 7 + 1 }
        : frequency === 'Monthly' ? { ...timing, type: type.MONTHLY, day: dayNumber } : { ...timing, type: type.DAILY }
      await Notifications.scheduleNotificationAsync({
        identifier: editing?.identifier,
        content: { title: 'GigWorker OS reminder', body: 'Open the app to review your reminder.',
          data: { account: user, topic, frequency, time, day } }, trigger,
      })
      await refresh()
      setEditing(null)
    } catch { setMessage('We couldn’t schedule this reminder.') }
    finally { setBusy(false) }
  }
  return <>
    <Card><Text style={styles.section}>{editing ? 'Edit reminder' : 'Schedule a reminder'}</Text>
      <Text style={styles.muted}>Reminders use this device’s local time.</Text>
      <Chips options={topicOptions} value={topic} onChange={setTopic} />
      <Chips options={[[ 'Daily', 'Daily' ], ['Weekly', 'Weekly'], ['Monthly', 'Monthly']]} value={frequency} onChange={setFrequency} />
      <Field label="Time (HH:MM)" value={time} onChangeText={setTime} maxLength={5} />
      {frequency !== 'Daily' && <Field label={frequency === 'Weekly' ? 'Day of week (1 Monday–7 Sunday)' : 'Day of month (1–28)'}
        value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} />}
      {!!message && <Notice warning>{message}</Notice>}
      <View style={styles.wrap}><Button label={editing ? 'Save reminder' : 'Enable reminder'} disabled={busy} onPress={() => { void schedule() }} />
        {editing && <Button label="Cancel edit" tone="plain" onPress={() => setEditing(null)} />}</View>
    </Card>
    <Card><Text style={styles.section}>Scheduled on this device</Text>
      {items.length ? items.map(item => <View key={item.identifier} style={[styles.divider, { paddingTop: 8, gap: 4 }]}>
        <Text style={styles.label}>{String(item.content.data?.topic)}</Text>
        <Text style={styles.muted}>{String(item.content.data?.frequency)} · {String(item.content.data?.time)}</Text>
        <View style={styles.wrap}><Button label="Edit reminder" tone="secondary" disabled={busy} onPress={() => {
          const data = item.content.data
          setEditing(item); setTopic(data.topic as typeof topics[number]); setFrequency(String(data.frequency)); setTime(String(data.time)); setDay(String(data.day)); setMessage('')
        }} />
          <Button label="Disable reminder" tone="plain" disabled={busy} onPress={() => {
            void Notifications.cancelScheduledNotificationAsync(item.identifier).then(refresh).catch(() => setMessage('We couldn’t disable this reminder.'))
            if (editing?.identifier === item.identifier) setEditing(null)
          }} /></View>
      </View>) : <Text style={styles.muted}>You have no scheduled reminders.</Text>}
    </Card>
  </>
}

export async function clearAccountReminders(userId?: string) {
  if (!userId || Platform.OS === 'web') return
  const items = await Notifications.getAllScheduledNotificationsAsync()
  await Promise.all(items.filter(item => item.content.data?.account === userId)
    .map(item => Notifications.cancelScheduledNotificationAsync(item.identifier)))
}
