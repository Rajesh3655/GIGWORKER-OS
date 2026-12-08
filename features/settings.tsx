import { useState } from 'react'
import { Platform, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { AccountGate } from '@/components/account-gate'
import { Button, Card, Field, Heading, Notice, Page, confirmAction, styles } from '@/components/ui'
import { type Intent, answer, localIntent, questions } from '@/lib/assistant'
import { today } from '@/lib/dates'
import { type Account, platformName, result, useAccount, useSession } from '@/lib/ledger'
import { shareText } from '@/lib/share'
import { db } from '@/lib/supabase'
import { ProfileForm } from './auth'
import { Importer, Platforms } from './platforms'
import { Reminders, clearAccountReminders } from './reminders'

const links = [
  ['platforms', 'Work platforms'], ['import', 'CSV import'], ['reminders', 'Reminders and notifications'],
  ['assistant', 'Finance assistant'], ['privacy', 'Privacy and security'], ['terms', 'Terms of use'], ['plus', 'GigWorker OS Plus'],
] as const

function Assistant({ data }: { data: Account }) {
  const [question, setQuestion] = useState('')
  const [response, setResponse] = useState('')
  const [ai, setAI] = useState(false)
  const [busy, setBusy] = useState(false)
  function respond(intent: Intent) {
    setResponse(answer(data, today(), intent, id => platformName(data, id)))
  }
  async function ask() {
    if (!question.trim()) return
    const local = localIntent(question)
    if (local) { respond(local); return }
    if (!ai) { setResponse('Try one of the suggested questions.'); return }
    setBusy(true)
    try {
      const choice = result(await db().functions.invoke<{ intent: Intent | null }>('assistant-intent', { body: { question } }))
      const intent = questions.find(([id]) => id === choice?.intent)?.[0]
      if (intent) respond(intent)
      else setResponse('Try a suggested question. AI interpretation may be unavailable.')
    } catch { setResponse('AI interpretation is unavailable. The suggested questions still work.') }
    finally { setBusy(false) }
  }
  return <>
    <Card><Text style={styles.section}>Ask about your records</Text>
      {questions.map(([intent, label]) => <Button key={intent} label={label} tone="secondary" disabled={busy} onPress={() => respond(intent)} />)}
      <Field label="Your question" value={question} onChangeText={setQuestion} maxLength={250} />
      <View style={styles.wrap}>
        <Button label="Ask" disabled={busy} onPress={() => { void ask() }} />
        <Button label={ai ? 'Turn off AI interpretation' : 'Enable optional AI interpretation'} tone="plain" disabled={busy} onPress={() => setAI(value => !value)} />
      </View>
      {ai && <Notice>Questions the app can’t recognise may be sent to an AI provider for classification. Keep personal details out of your question.</Notice>}
      {!!response && <Notice>{response}</Notice>}
    </Card>
  </>
}

function Privacy({ data }: { data: Account }) {
  const user = useSession(state => state.session?.user)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [deletion, setDeletion] = useState('')
  async function exportAccount() {
    try {
      setBusy(true)
      setMessage('')
      await shareText('gigworker-account.json', JSON.stringify({
        phone: user?.phone, profile: data.profile, earnings: data.earnings,
        expenses: data.expenses, platforms: data.platforms, reviews: data.reviewed, imports: data.imports,
      }, null, 2), 'application/json')
    } catch { setMessage('The account export could not be prepared.') }
    finally { setBusy(false) }
  }
  async function remove() {
    setBusy(true)
    setMessage('')
    try {
      const response = result(await db().functions.invoke<{ deleted: boolean }>('delete-account', { body: {} }))
      if (!response?.deleted) throw new Error('Account still exists')
      await clearAccountReminders(user?.id).catch(() => undefined)
      await db().auth.signOut({ scope: 'local' })
      useSession.getState().setSession(null)
    } catch { setMessage('Account deletion could not be completed. Try again.') }
    finally { setBusy(false) }
  }
  return <>
    <Card><Text style={styles.section}>Your information</Text>
      <Text style={styles.body}>Your account stores your verified phone number, profile, work records and receipts. Supabase stores these records to sync them across devices.</Text>
      <Text style={styles.body}>Receipts are private. Save copies from individual expenses before deleting your account. Account export includes transaction data and receipt references.</Text>
      <Text style={styles.body}>Reminder schedules are stored on your device. Optional AI interpretation sends eligible question text to the configured provider. You can use the tracker without it.</Text>
      <Button label="Export account data" tone="secondary" disabled={busy} onPress={() => { void exportAccount() }} />
    </Card>
    <Card><Text style={styles.section}>Delete your account</Text>
      <Text style={styles.body}>This permanently removes your profile, financial records and receipts from this account.</Text>
      <Field label="Type DELETE to continue" value={deletion} onChangeText={setDeletion} autoCapitalize="characters" />
      <Button label="Delete account" tone="danger" disabled={busy || deletion !== 'DELETE'} onPress={() =>
        confirmAction('Permanently delete your account?', 'Download anything you want to keep before confirming.', () => { void remove() })} />
      {!!message && <Notice warning>{message}</Notice>}
    </Card>
  </>
}

function SettingsPage() {
  const { section: screen } = useLocalSearchParams<{ section?: string }>()
  const { data } = useAccount()
  const user = useSession(state => state.session?.user)
  const [error, setError] = useState('')
  if (!data) return null
  const link = links.find(([route]) => screen === route)
  async function signOut() {
    setError('')
    try {
      await clearAccountReminders(user?.id).catch(() => undefined)
      const { error } = await db().auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch { setError('We couldn’t sign out. Try again.') }
  }
  return <Page maxWidth={720}><Heading title={link?.[1] ?? 'Profile and settings'} back />
    {screen === 'platforms' ? <Platforms data={data} /> : screen === 'import' ? <Importer data={data} />
      : screen === 'reminders' ? <Reminders /> : screen === 'privacy' ? <Privacy data={data} />
      : screen === 'assistant' ? <Assistant data={data} /> : screen === 'terms' ? <Terms />
      : screen === 'plus' ? <Card><Text style={styles.section}>Planned features</Text>
        <Text style={styles.body}>GigWorker OS Plus may offer additional reporting and insights in a future release. Core tracking is available for free.</Text></Card>
      : <>
        <ProfileForm account={data} />
        <Card>{links.map(([route, title]) => <Button key={route} label={title} icon="chevron-forward" tone="plain"
          onPress={() => router.push({ pathname: '/settings', params: { section: route } })} />)}</Card>
        {Platform.OS !== 'web' && <Text style={styles.muted}>Signing out clears this account’s reminders on this device.</Text>}
        <Button label="Sign out" tone="danger" icon="log-out-outline" onPress={() => { void signOut() }} />
        {!!error && <Notice warning>{error}</Notice>}
      </>}
  </Page>
}

function Terms() {
  return <Card><Text style={styles.section}>Using GigWorker OS</Text>
    <Text style={styles.body}>Use the app to maintain your own records. Upload statements and receipts you have permission to use and keep access to your phone and verification codes secure.</Text>
    <Text style={styles.body}>Reports depend on the records you enter and review. Check them against your own statements before making financial decisions. Budgeting suggestions are for general information.</Text>
    <Text style={styles.body}>You can export your records and request deletion from Privacy and security.</Text>
  </Card>
}

export function SettingsRoute() { return <AccountGate><SettingsPage /></AccountGate> }
