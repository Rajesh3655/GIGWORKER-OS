import { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Controller, useForm, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import * as ImagePicker from 'expo-image-picker'
import { AccountGate, goEntry } from '@/components/account-gate'
import { Button, Card, Chips, Empty, Field, Heading, Icon, Notice, Page, c, confirmAction, styles } from '@/components/ui'
import { categories, lineLabels, payments } from '@/lib/catalog'
import { dateLabel, isDate, today } from '@/lib/dates'
import { type Earning, type Expense, income, incomeFields, money, moneyInput, parseMoney } from '@/lib/finance'
import { type Account, errorMessage, platformName, result, saveRow, useAccount, useSave, useSession } from '@/lib/ledger'
import { removeReceipt, uploadReceipt } from '@/lib/receipts'
import { db } from '@/lib/supabase'
import { earningForm, expenseForm } from '@/lib/validation'

type Kind = 'earning' | 'expense'
type Entry = Earning | Expense
type EarningInput = z.input<typeof earningForm>
type ExpenseInput = z.input<typeof expenseForm>
const amountOf = (entry: Entry) => 'amount' in entry ? entry.amount : income(entry)

export function TransactionLine({ account, entry, kind }: { account: Account; entry: Entry; kind: Kind }) {
  const expense = 'category' in entry
  return <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${expense ? entry.category : platformName(account, entry.platform_id)} ${money(amountOf(entry))}`}
    onPress={() => goEntry(kind, entry.work_date, entry.id)} style={[styles.between, { paddingVertical: 9 }]}>
    <View style={styles.row}>
      <View style={{ padding: 9, borderRadius: 11, backgroundColor: expense ? c.warningBg : c.soft }}>
        <Icon name={expense ? 'arrow-up-outline' : 'arrow-down-outline'} color={expense ? c.warning : c.green} size={17} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.label}>{expense ? entry.category : platformName(account, entry.platform_id)}</Text>
        <Text style={styles.small}>{dateLabel(entry.work_date)} · {expense ? platformName(account, entry.platform_id) : entry.source}</Text>
      </View>
    </View>
    <Text style={styles.label}>{money(amountOf(entry))}</Text>
  </Pressable>
}

export function LedgerList({ kind }: { kind: Kind }) {
  const { data: account } = useAccount()
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('')
  const [category, setCategory] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [sort, setSort] = useState('date')
  const [showFilters, setShowFilters] = useState(false)
  const [limit, setLimit] = useState(40)
  if (!account) return null
  const expense = kind === 'expense'
  const label = expense ? 'Expenses' : 'Earnings'
  const rows: Entry[] = (expense ? account.expenses : account.earnings)
  const invalidDates = (!!start && !isDate(start)) || (!!end && !isDate(end)) || (!!start && !!end && start > end)
  const visible = rows.filter(entry => (
    (!platform || (platform === 'shared' ? !entry.platform_id : entry.platform_id === platform)) &&
    (!category || ('category' in entry && entry.category === category)) &&
    (invalidDates || ((!start || entry.work_date >= start) && (!end || entry.work_date <= end))) &&
    (entry.notes + ' ' + platformName(account, entry.platform_id) + ('category' in entry ? ' ' + entry.category : '')).toLowerCase().includes(search.trim().toLowerCase())
  )).sort((a, b) => sort === 'amount' ? amountOf(b) - amountOf(a) : b.work_date.localeCompare(a.work_date))
  return <Page>
    <Heading title={label} subtitle={expense ? 'Keep track of what it costs to work.' : 'Record income across the platforms you work with.'}
      action={<Button label={expense ? 'Add expense' : 'Add earnings'} icon="add" onPress={() => goEntry(kind)} />} />
    {!expense && <View style={styles.wrap}>
      <Button label="Platforms" tone="secondary" icon="layers-outline" onPress={() => router.push('/settings?section=platforms')} />
      <Button label="Import CSV" tone="secondary" icon="cloud-upload-outline" onPress={() => router.push('/settings?section=import')} />
    </View>}
    <Card>
      <View style={styles.between}><Text style={styles.section}>Transactions</Text>
        <Button label={showFilters ? 'Hide filters' : 'Filters'} icon="options-outline" tone="plain" onPress={() => setShowFilters(value => !value)} /></View>
      <Field label="Search transactions" value={search} onChangeText={setSearch} placeholder="Search names or notes" />
      {showFilters && <>
        <Text style={styles.label}>Platform</Text>
        <Chips value={platform} onChange={setPlatform} options={[
          ['', 'All platforms'], ...(expense ? [['shared', 'Shared'] as const] : []), ...account.platforms.map(row => [row.id, row.name] as const),
        ]} />
        {expense && <><Text style={styles.label}>Category</Text><Chips value={category} onChange={setCategory}
          options={[[ '', 'All categories' ], ...categories.map(value => [value, value] as const)]} /></>}
        <Field label="From (YYYY-MM-DD)" value={start} onChangeText={setStart} maxLength={10} />
        <Field label="To (YYYY-MM-DD)" value={end} onChangeText={setEnd} maxLength={10} />
        {invalidDates && <Notice warning>Enter a valid date range to apply the date filter.</Notice>}
        <Chips value={sort} onChange={setSort} options={[[ 'date', 'Newest' ], ['amount', 'Highest amount']]} />
      </>}
      <View style={styles.between}><Text style={styles.small}>{visible.length} records</Text>
        <Text style={styles.amount}>{money(visible.reduce((sum, entry) => sum + amountOf(entry), 0))}</Text></View>
      {visible.slice(0, limit).map(entry => <View key={entry.id} style={styles.divider}><TransactionLine account={account} entry={entry} kind={kind} /></View>)}
      {visible.length > limit && <Button label="Load more" tone="secondary" onPress={() => setLimit(value => value + 40)} />}
    </Card>
    {visible.length === 0 && <Empty title="No transactions found" details={rows.length ? 'Try a different filter or search.' : `Add your first ${expense ? 'work expense' : 'earnings entry'} to get started.`} />}
  </Page>
}

function FormField<T extends FieldValues>({ control, name, label, number, maxLength }: {
  control: Control<T>; name: FieldPath<T>; label: string; number?: boolean; maxLength?: number;
}) {
  return <Controller control={control} name={name} render={({ field, fieldState }) => <Field label={label}
    value={String(field.value ?? '')} onChangeText={field.onChange} onBlur={field.onBlur}
    keyboardType={number ? 'decimal-pad' : 'default'} maxLength={maxLength} error={fieldState.error?.message} />} />
}

function PlatformSelect({ account, value, change, shared, previous }: {
  account: Account; value: string; change: (id: string) => void; shared?: boolean; previous?: string | null;
}) {
  const choices = account.platforms.filter(row => row.enabled || row.id === previous).map(row => [row.id, row.name] as const)
  return <>
    <Text style={styles.label}>Platform</Text>
    <Chips value={value} onChange={change} options={shared ? [['', 'Shared across platforms'], ...choices] : choices} />
    {!shared && !choices.length && <Button label="Enable a work platform" tone="secondary" onPress={() => router.push('/settings?section=platforms')} />}
  </>
}

function EarningEditor({ account, entry, date }: { account: Account; entry?: Earning; date: string }) {
  const [message, setMessage] = useState('')
  const form = useForm<EarningInput, unknown, z.output<typeof earningForm>>({
    resolver: zodResolver(earningForm),
    defaultValues: {
      platform_id: entry?.platform_id ?? account.platforms.find(row => row.is_primary)?.id ?? account.platforms.find(row => row.enabled)?.id ?? '',
      work_date: entry?.work_date ?? date, base: '', incentives: '', bonuses: '', deductions: '', tips: '', other: '',
      minutes: entry ? String(entry.minutes) : '', deliveries: entry ? String(entry.deliveries) : '',
      source: entry?.source ?? 'manual', notes: entry?.notes ?? '',
      ...(entry ? Object.fromEntries(incomeFields.map(field => [field, moneyInput(entry[field])])) : {}),
    },
  })
  const values = form.watch()
  const moneyFields = Object.fromEntries(incomeFields.map(field => [field, parseMoney(values[field]) ?? 0])) as Record<typeof incomeFields[number], number>
  const save = useSave(async (data: z.output<typeof earningForm>) => {
    const fields = Object.fromEntries(incomeFields.map(field => [field, parseMoney(data[field])]))
    result(await saveRow('earnings', { ...data, ...fields, minutes: Number(data.minutes), deliveries: Number(data.deliveries) }, entry?.id))
  })
  const submit = form.handleSubmit(async data => {
    setMessage('')
    try { await save.mutateAsync(data); leave('earnings') } catch (error) { setMessage(errorMessage(error)) }
  })
  return <Page maxWidth={650}>
    <Heading title={entry ? 'Edit earnings' : 'Add earnings'} back />
    <Card>
      <PlatformSelect account={account} value={values.platform_id} change={id => form.setValue('platform_id', id)} previous={entry?.platform_id} />
      {!!form.formState.errors.platform_id && <Notice warning>Select a platform.</Notice>}
      <FormField control={form.control} name="work_date" label="Work date (YYYY-MM-DD)" maxLength={10} />
      {incomeFields.map(field => <FormField key={field} control={form.control} name={field} label={lineLabels[field] + ' (₹)'} number />)}
      <View style={styles.between}><Text style={styles.label}>Total earnings</Text>
        <Text style={styles.amount}>{money(income({ ...values, ...moneyFields, id: '', minutes: 0, deliveries: 0 }))}</Text></View>
      <FormField control={form.control} name="minutes" label="Working time (minutes)" number />
      <FormField control={form.control} name="deliveries" label="Completed deliveries" number />
      <FormField control={form.control} name="notes" label="Notes" maxLength={500} />
      <Text style={styles.label}>Record status</Text>
      <Chips value={values.source} onChange={value => form.setValue('source', value)}
        options={[[ 'manual', 'Recorded' ], ['confirmed', 'Confirmed'], ['estimated', 'Estimated'], ...(entry?.source === 'imported' ? [['imported', 'Imported'] as const] : [])]} />
      {!!message && <Notice warning>{message}</Notice>}
      <Button label="Save earnings" disabled={save.isPending} onPress={() => { void submit() }} />
    </Card>
    {entry && <DeleteEntry entry={entry} kind="earning" />}
  </Page>
}

function ExpenseEditor({ account, entry, date }: { account: Account; entry?: Expense; date: string }) {
  const user = useSession(state => state.session?.user.id)
  const [message, setMessage] = useState('')
  const [attachment, setAttachment] = useState<ImagePicker.ImagePickerAsset | null>(null)
  const [keepReceipt, setKeepReceipt] = useState(!!entry?.receipt_path)
  const form = useForm<ExpenseInput, unknown, z.output<typeof expenseForm>>({
    resolver: zodResolver(expenseForm),
    defaultValues: {
      platform_id: entry?.platform_id ?? '', work_date: entry?.work_date ?? date,
      amount: entry ? moneyInput(entry.amount) : '', category: (entry?.category as ExpenseInput['category']) ?? 'Petrol',
      payment: (entry?.payment as ExpenseInput['payment']) ?? 'Cash', notes: entry?.notes ?? '',
    },
  })
  const values = form.watch()
  const save = useSave(async (data: ExpenseInput) => {
    let newPath: string | null = null
    const before = entry?.receipt_path ?? null
    if (attachment && user) newPath = await uploadReceipt(user, attachment)
    const receipt_path = newPath ?? (keepReceipt ? before : null)
    try {
      result(await saveRow('expenses', { ...data, platform_id: data.platform_id || null, amount: parseMoney(data.amount), receipt_path }, entry?.id))
    } catch (error) {
      if (newPath) await removeReceipt(newPath).catch(() => undefined)
      throw error
    }
    if (before && before !== receipt_path) await removeReceipt(before).catch(() => undefined)
  })
  async function attach() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 })
      if (!picked.canceled) {
        setAttachment(picked.assets[0])
        setMessage('')
      }
    } catch { setMessage('We couldn’t open the image picker.') }
  }
  async function open() {
    if (!entry?.receipt_path) return
    try {
      const link = result(await db().storage.from('receipts').createSignedUrl(entry.receipt_path, 60))
      if (link) await Linking.openURL(link.signedUrl)
    } catch { setMessage('We couldn’t load the receipt.') }
  }
  const submit = form.handleSubmit(async data => {
    setMessage('')
    try { await save.mutateAsync(data); leave('expenses') } catch { setMessage('We couldn’t save the expense. Check your connection and use a JPEG, PNG or WebP receipt under 5 MB.') }
  })
  return <Page maxWidth={650}>
    <Heading title={entry ? 'Edit expense' : 'Add expense'} back />
    <Card>
      <FormField control={form.control} name="amount" label="Amount (₹)" number />
      <FormField control={form.control} name="work_date" label="Date (YYYY-MM-DD)" maxLength={10} />
      <Text style={styles.label}>Category</Text><Chips value={values.category} onChange={value => form.setValue('category', value)}
        options={categories.map(item => [item, item] as const)} />
      <Text style={styles.label}>Payment method</Text><Chips value={values.payment} onChange={value => form.setValue('payment', value)}
        options={payments.map(item => [item, item] as const)} />
      <PlatformSelect account={account} value={values.platform_id} change={id => form.setValue('platform_id', id)} shared previous={entry?.platform_id} />
      <FormField control={form.control} name="notes" label="Description" maxLength={500} />
      <View style={styles.wrap}>
        <Button label={attachment || keepReceipt ? 'Replace receipt' : 'Attach receipt'} tone="secondary" icon="attach-outline" onPress={() => { void attach() }} />
        {keepReceipt && !attachment && <Button label="View receipt" tone="plain" onPress={() => { void open() }} />}
        {(attachment || keepReceipt) && <Button label="Remove receipt" tone="plain" onPress={() => { setAttachment(null); setKeepReceipt(false) }} />}
      </View>
      {!!attachment && <Text style={styles.small}>{attachment.fileName ?? 'Receipt selected'}</Text>}
      {!!message && <Notice warning>{message}</Notice>}
      <Button label="Save expense" disabled={save.isPending} onPress={() => { void submit() }} />
    </Card>
    {entry && <DeleteEntry entry={entry} kind="expense" />}
  </Page>
}

function leave(fallback: 'earnings' | 'expenses') {
  if (router.canGoBack()) router.back()
  else router.replace(fallback === 'earnings' ? '/earnings' : '/expenses')
}

function DeleteEntry({ entry, kind }: { entry: Entry; kind: Kind }) {
  const table = kind === 'earning' ? 'earnings' : 'expenses'
  const label = kind === 'earning' ? 'earnings entry' : 'expense'
  const remove = useSave(async () => {
    result(await db().from(table).delete().eq('id', entry.id).select('id').single())
    if ('receipt_path' in entry && entry.receipt_path) await removeReceipt(entry.receipt_path).catch(() => undefined)
  })
  return <>
    {remove.isError && <Notice warning>{errorMessage(remove.error)}</Notice>}
    <Button label={`Delete ${label}`} tone="danger" icon="trash-outline" disabled={remove.isPending}
      onPress={() => confirmAction(`Delete this ${label}?`, 'The entry will be removed from your records and totals.', () => {
        remove.mutate(undefined, { onSuccess: () => leave(table) })
      })} />
  </>
}

function EntryScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string; kind?: string }>()
  const { data } = useAccount()
  if (!data) return null
  const date = params.date && isDate(params.date) && params.date <= today() ? params.date : today()
  if (params.kind === 'expense') {
    const entry = data.expenses.find(row => row.id === params.id)
    if (!params.id || entry) return <ExpenseEditor key={params.id ?? date} account={data} date={date} entry={entry} />
  } else {
    const entry = data.earnings.find(row => row.id === params.id)
    if (!params.id || entry) return <EarningEditor key={params.id ?? date} account={data} date={date} entry={entry} />
  }
  return <Page><Heading title="Entry unavailable" back /><Notice>This entry may have been removed.</Notice></Page>
}

export function EntryRoute() { return <AccountGate><EntryScreen /></AccountGate> }
