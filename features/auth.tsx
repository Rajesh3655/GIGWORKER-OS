import { useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import { Button, Card, Chips, Field, Heading, Notice, Page, c, styles } from '@/components/ui'
import { providers } from '@/lib/catalog'
import { moneyInput, parseMoney } from '@/lib/finance'
import { db, supabase } from '@/lib/supabase'
import { type Account, type Profile, errorMessage, result, useSave, useSession } from '@/lib/ledger'

export function SignIn() {
  const [number, setNumber] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'phone' | 'otp'>('phone')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const phone = '+91' + number.replace(/\s/g, '')
  async function send() {
    setMessage('')
    if (!/^\+91[6-9]\d{9}$/.test(phone)) { setMessage('Enter a valid 10-digit Indian mobile number.'); return }
    setBusy(true)
    try {
      result(await db().auth.signInWithOtp({ phone }))
      setStage('otp')
    } catch { setMessage('We couldn’t send a code. Check your number and try again shortly.') }
    finally { setBusy(false) }
  }
  async function verify() {
    setMessage('')
    if (!/^\d{6}$/.test(code)) { setMessage('Enter the six-digit code.'); return }
    setBusy(true)
    try { result(await db().auth.verifyOtp({ phone, token: code, type: 'sms' })) }
    catch { setMessage('This code couldn’t be verified. Check it or request a new code.') }
    finally { setBusy(false) }
  }
  return <Page maxWidth={550}>
    <View style={{ backgroundColor: c.forest, borderRadius: 25, padding: 25, gap: 16 }}>
      <View style={styles.row}>
        <Image source={require('../assets/icon.png')} style={{ width: 38, height: 38, borderRadius: 8 }} />
        <Text style={{ color: c.lime, fontWeight: '800', fontSize: 16 }}>GigWorker OS</Text>
      </View>
      <Text style={{ color: c.white, fontSize: 36, lineHeight: 39, letterSpacing: -1.5, fontWeight: '800' }}>See what you keep.</Text>
      <Text style={{ color: '#d6e7d9', fontSize: 15, lineHeight: 22 }}>Track earnings, work expenses and take-home pay across your gig platforms.</Text>
    </View>
    <Card>
      <Text style={styles.section}>{stage === 'phone' ? 'Sign in or create an account' : 'Verify your number'}</Text>
      {stage === 'phone'
        ? <Field label="Indian mobile number (+91)" value={number} onChangeText={setNumber} keyboardType="phone-pad" maxLength={14} />
        : <><Text style={styles.muted}>Enter the code sent to {phone}.</Text>
          <Field label="Verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" /></>}
      {!supabase && <Notice warning>Connect this build to Supabase to enable sign-in.</Notice>}
      {!!message && <Notice warning>{message}</Notice>}
      <Button label={busy ? 'Please wait…' : stage === 'phone' ? 'Send verification code' : 'Verify and continue'} disabled={busy || !supabase}
        onPress={() => { void (stage === 'phone' ? send() : verify()) }} />
      {stage === 'otp' && <View style={styles.wrap}>
        <Button label="Resend code" tone="secondary" disabled={busy} onPress={() => { void send() }} />
        <Button label="Change number" tone="plain" disabled={busy} onPress={() => { setCode(''); setMessage(''); setStage('phone') }} />
      </View>}
    </Card>
  </Page>
}

const vehicles = ['Motorcycle', 'Scooter', 'Electric two-wheeler', 'Bicycle', 'Car', 'Other'].map(option => [option, option] as const)

export function ProfileForm({ account, onboarding = false }: { account: Account; onboarding?: boolean }) {
  const phone = useSession(state => state.session?.user.phone)
  const profile = account.profile
  const [name, setName] = useState(profile?.full_name ?? '')
  const [city, setCity] = useState(profile?.city ?? 'Bengaluru')
  const [locale, setLocale] = useState(profile?.locale ?? 'en')
  const [vehicle, setVehicle] = useState(profile?.vehicle ?? '')
  const [selected, setSelected] = useState<string[]>([])
  const [primary, setPrimary] = useState('')
  const [target, setTarget] = useState(profile?.daily_target == null ? '' : moneyInput(profile.daily_target))
  const [savings, setSavings] = useState(profile?.savings_target == null ? '' : moneyInput(profile.savings_target))
  const [message, setMessage] = useState('')
  const save = useSave(async (data: Profile) => {
    if (onboarding) result(await db().rpc('complete_onboarding', {
      p_profile: data, p_primary: primary,
      p_platforms: providers.filter(([id]) => selected.includes(id)).map(([provider, name]) => ({ provider, name })),
    }))
    else result(await db().from('profiles').update(data).eq('user_id', useSession.getState().session?.user.id ?? '').select('user_id').single())
  })

  function toggle(id: string) {
    const next = selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]
    setSelected(next)
    if (!next.includes(primary)) setPrimary(next[0] ?? '')
  }

  async function submit() {
    setMessage('')
    if (!name.trim() || !city.trim() || !vehicle || (onboarding && !selected.length)) {
      setMessage('Enter your name, city and vehicle, and select a platform during setup.')
      return
    }
    const daily_target = target.trim() ? parseMoney(target) : null
    const savings_target = savings.trim() ? parseMoney(savings) : null
    if ((target.trim() && daily_target === null) || (savings.trim() && savings_target === null)) {
      setMessage('Enter valid rupee amounts or leave targets blank.')
      return
    }
    try {
      await save.mutateAsync({ full_name: name.trim(), city: city.trim(), locale, vehicle, daily_target, savings_target })
      setMessage(onboarding ? '' : 'Profile saved.')
    } catch (error) { setMessage(errorMessage(error)) }
  }

  return <Card>
    <Field label="Full name" value={name} onChangeText={setName} maxLength={100} autoComplete="name" />
    <Field label="Mobile number" value={phone ? '+' + phone.replace(/^\+/, '') : ''} editable={false} />
    <Field label="City" value={city} onChangeText={setCity} maxLength={100} />
    <Text style={styles.label}>Preferred language</Text>
    <Chips value={locale} options={[[ 'en', 'English' ], ['kn', 'Kannada'], ['hi', 'Hindi']]} onChange={setLocale} />
    {locale !== 'en' && <Text style={styles.muted}>Your preference is saved. The app is currently available in English.</Text>}
    <Text style={styles.label}>Vehicle</Text><Chips value={vehicle} options={vehicles} onChange={setVehicle} />
    {onboarding && <>
      <Text style={styles.label}>Work platforms</Text>
      <View style={styles.wrap}>{providers.map(([id, label]) => <Pressable key={id} accessibilityRole="checkbox"
        accessibilityState={{ checked: selected.includes(id) }} onPress={() => toggle(id)}
        style={{ padding: 10, borderRadius: 10, backgroundColor: selected.includes(id) ? c.lime : c.soft }}>
        <Text style={styles.label}>{selected.includes(id) ? '✓ ' : ''}{label}</Text>
      </Pressable>)}</View>
      {selected.length > 0 && <><Text style={styles.label}>Primary platform</Text>
        <Chips value={primary} options={providers.filter(([id]) => selected.includes(id))} onChange={setPrimary} /></>}
    </>}
    <Field label="Daily earnings target (₹, optional)" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
    <Field label="Monthly savings target (₹, optional)" value={savings} onChangeText={setSavings} keyboardType="decimal-pad" />
    {!!message && <Notice warning={message !== 'Profile saved.'}>{message}</Notice>}
    <Button label={onboarding ? 'Finish setup' : 'Save profile'} disabled={save.isPending} onPress={() => { void submit() }} />
  </Card>
}

export function Onboarding({ account }: { account: Account }) {
  return <Page maxWidth={620}><Heading title="Set up your account" subtitle="Choose the platforms and vehicle you work with." />
    <ProfileForm account={account} onboarding />
    <Button label="Sign out" tone="plain" onPress={() => { void supabase?.auth.signOut({ scope: 'local' }) }} />
  </Page>
}
