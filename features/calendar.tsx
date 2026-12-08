import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { AccountGate, goEntry } from '@/components/account-gate'
import { Metrics, Trend, profitLabel } from '@/components/financial'
import { Button, Card, Chips, Empty, Field, Heading, Notice, Page, c, styles } from '@/components/ui'
import { lineLabels } from '@/lib/catalog'
import { addDays, addMonths, bounds, dateLabel, datesBetween, isDate, today } from '@/lib/dates'
import { type Day, daily, income, incomeFields, money, summarize } from '@/lib/finance'
import { platformName, result, useAccount, useSave } from '@/lib/ledger'
import { db } from '@/lib/supabase'
import { TransactionLine } from './ledger'

const columnNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function DayCell({ date, day, thisPeriod, platform, current }: { date: string; day?: Day; thisPeriod: boolean; platform: string; current: string }) {
  const color = day?.actual ? day.profit < 0 ? c.danger : c.green : day ? c.warning : c.muted
  return <Pressable onPress={() => router.push({ pathname: '/day', params: { date, ...(platform ? { platform } : {}) } })}
    accessibilityRole="button" accessibilityLabel={`${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}${day
      ? `, earnings ${money(day.earnings)}, expenses ${money(day.expenses)}, ${profitLabel(day, platform)} ${money(day.profit)}` : ', no activity'}`}
    style={({ pressed }) => ({ width: '14.2857%', minHeight: 68, padding: 3, opacity: pressed || !thisPeriod ? 0.55 : 1 })}>
    <View style={{ flex: 1, backgroundColor: day ? day.actual ? day.profit < 0 ? c.dangerBg : c.soft : c.warningBg : c.bg,
      borderRadius: 8, borderWidth: 1, borderColor: date === current ? c.green : 'transparent', paddingHorizontal: 3, paddingVertical: 4 }}>
      <Text style={{ color: c.ink, fontWeight: date === current ? '800' : '600', fontSize: 11 }}>{Number(date.slice(-2))}</Text>
      {day && <>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ fontSize: 9, color: c.ink }}>{day.earnings >= 0 ? '+' : ''}{money(day.earnings, true)}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ fontSize: 9, color: c.muted }}>−{money(day.expenses, true)}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ fontSize: 9, color, fontWeight: '800' }}>
          {day.actual ? '' : '~'}{money(day.profit, true)}
        </Text>
      </>}
    </View>
  </Pressable>
}

export function Calendar() {
  const { data } = useAccount()
  const current = today()
  const [anchor, setAnchor] = useState(current)
  const [period, setPeriod] = useState<'month' | 'week'>('month')
  const [platform, setPlatform] = useState('')
  const [jump, setJump] = useState('')
  const [selecting, setSelecting] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const { start, end } = bounds(anchor, period)
  const recordedEnd = end < current ? end : current
  const days = useMemo(() => data ? daily(data, start, recordedEnd, platform) : [], [data, start, recordedEnd, platform])
  if (!data) return null
  const totals = summarize(days)
  const indexed = new Map(days.map(day => [day.date, day]))
  const cells = datesBetween(bounds(start, 'week').start, bounds(end, 'week').end)
  const previous = bounds(addMonths(anchor, -1), 'month')
  const earlier = summarize(daily(data, previous.start, previous.end, platform))
  const hasPrevious = earlier.working > 0 || earlier.expenses > 0
  function move(amount: number) {
    const date = period === 'month' ? addMonths(anchor, amount) : addDays(anchor, amount * 7)
    if (date >= '1900-01-01' && date <= '2200-12-31') setAnchor(date)
  }
  return <Page>
    <Heading title="Financial calendar" subtitle="Review what came in, what went out and what you kept." />
    <Chips value={period} onChange={setPeriod} options={[[ 'month', 'Month' ], ['week', 'Week']]} />
    <Metrics total={totals} platform={platform} />
    <Card style={{ paddingHorizontal: 10 }}>
      <View style={[styles.between, { gap: 2 }]}>
        <Button label="Previous" icon="chevron-back" tone="plain" onPress={() => move(-1)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Select month and year" onPress={() => {
          setSelecting(value => !value); setJump(anchor.slice(0, 7)); setInvalid(false)
        }}>
          <Text style={[styles.label, { textAlign: 'center' }]}>{period === 'month'
            ? dateLabel(start, { month: 'long', year: 'numeric' }) : `${dateLabel(start)}–${dateLabel(end)}`}</Text>
        </Pressable>
        <Button label="Next" icon="chevron-forward" tone="plain" onPress={() => move(1)} />
      </View>
      <View style={styles.wrap}>
        <Button label="Current month" tone="secondary" onPress={() => { setAnchor(current); setPeriod('month') }} />
        <Button label="Today" tone="secondary" icon="today-outline" onPress={() => router.push({ pathname: '/day', params: { date: current } })} />
      </View>
      {selecting && <View style={{ gap: 8 }}>
        <Field label="Month and year (YYYY-MM)" value={jump} onChangeText={setJump} maxLength={7} error={invalid ? 'Enter a valid month and year.' : undefined} />
        <Button label="Go to month" tone="secondary" onPress={() => {
          const date = jump + '-01'
          if (!isDate(date)) { setInvalid(true); return }
          setAnchor(date); setPeriod('month'); setSelecting(false)
        }} />
      </View>}
      <Chips value={platform} onChange={setPlatform} options={[[ '', 'All platforms' ], ...data.platforms.map(row => [row.id, row.name] as const)]} />
      <View style={{ flexDirection: 'row' }}>{columnNames.map(name => <Text key={name}
        style={[styles.small, { textAlign: 'center', width: '14.2857%' }]}>{name}</Text>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells.map(date => <DayCell key={date} date={date}
        day={indexed.get(date)} thisPeriod={date >= start && date <= end} platform={platform} current={current} />)}</View>
      <Text style={styles.small}>From top to bottom, each date shows earnings, expenses and profit. A tilde marks a provisional result.</Text>
      {!!platform && <Notice>Shared expenses are excluded from platform margin. Switch to All platforms to include them once.</Notice>}
      {!days.length && <Text style={styles.muted}>No financial activity in this period.</Text>}
    </Card>
    <Card>
      <Text style={styles.section}>{period === 'week' ? 'Weekly summary' : 'Monthly summary'}</Text>
      <Detail label="Active working days" value={String(totals.working)} />
      <Detail label="Working hours" value={(totals.minutes / 60).toFixed(1)} />
      <Detail label="Average earnings per active date" value={money(totals.averageIncome)} />
      <Detail label="Average expenses per active date" value={money(totals.averageExpenses)} />
      <Detail label={`Average ${profitLabel(totals, platform).toLowerCase()} per active date`} value={money(totals.averageProfit)} />
      {totals.best && <Detail label="Best earning day" value={`${dateLabel(totals.best.date)} · ${money(totals.best.earnings)}`} />}
      {totals.highestExpense && <Detail label="Highest expense day" value={`${dateLabel(totals.highestExpense.date)} · ${money(totals.highestExpense.expenses)}`} />}
      {period === 'month' && hasPrevious && <Detail label="Earnings change from prior month" value={money(totals.earnings - earlier.earnings)} />}
    </Card>
    <Trend days={days} />
  </Page>
}

export function Detail({ label, value }: { label: string; value: string }) {
  return <View style={styles.between}><Text style={[styles.muted, { flexShrink: 1 }]}>{label}</Text><Text style={styles.label}>{value}</Text></View>
}

function DayDetail() {
  const { date: param, platform } = useLocalSearchParams<{ date?: string; platform?: string }>()
  const { data } = useAccount()
  const date = param && isDate(param) ? param : today()
  const future = date > today()
  const review = useSave(async (complete: boolean) => {
    if (complete) result(await db().from('day_reviews').upsert({ work_date: date }, { onConflict: 'user_id,work_date' }))
    else result(await db().from('day_reviews').delete().eq('work_date', date))
  })
  if (!data) return null
  const selectedPlatform = data.platforms.some(row => row.id === platform) ? platform ?? '' : ''
  const earnings = data.earnings.filter(row => row.work_date === date && (!selectedPlatform || row.platform_id === selectedPlatform))
  const expense = data.expenses.filter(row => row.work_date === date && (!selectedPlatform || row.platform_id === selectedPlatform))
  const totals = summarize(daily(data, date, date, selectedPlatform))
  const shared = data.expenses.filter(row => row.work_date === date && !row.platform_id).reduce((sum, row) => sum + row.amount, 0)
  const completed = data.reviewed.includes(date)
  const active = !!(earnings.length || expense.length)
  return <Page maxWidth={780}>
    <Heading title={dateLabel(date, { day: 'numeric', month: 'long', year: 'numeric' })}
      subtitle={selectedPlatform ? platformName(data, selectedPlatform) : dateLabel(date, { weekday: 'long' })} back />
    {active ? <>
      <Metrics total={totals} platform={selectedPlatform} />
      {!totals.actual && <Notice warning>{selectedPlatform
        ? `Platform margin excludes ${money(shared)} in shared costs.`
        : completed ? 'Estimated income makes this result provisional.' : 'Profit is provisional until you confirm that all expenses have been recorded.'}</Notice>}
    </> : <Empty title={future ? 'Upcoming date' : 'No entries for this date'} details={future ? 'Work entries can be added once this date arrives.' : 'Add earnings or an expense to start tracking this day.'} />}
    {!future && <View style={styles.wrap}>
      <Button label="Add earnings" icon="add" onPress={() => goEntry('earning', date)} />
      <Button label="Add expense" icon="add" tone="secondary" onPress={() => goEntry('expense', date)} />
      {!selectedPlatform && (active || completed) && <Button label={completed ? 'Reopen expense review' : 'Mark expenses complete'}
        tone="plain" disabled={review.isPending} onPress={() => review.mutate(!completed)} />}
    </View>}
    {review.isError && <Notice warning>We couldn’t update this day’s review. Try again.</Notice>}
    {active && <>
      <Card>
        <Text style={styles.section}>Activity</Text>
        <Detail label="Working hours" value={(totals.minutes / 60).toFixed(1)} />
        <Detail label="Completed deliveries" value={String(totals.deliveries)} />
        {totals.perHour !== null && <Detail label={`${profitLabel(totals, selectedPlatform)} per hour`} value={money(totals.perHour)} />}
        {totals.perDelivery !== null && <Detail label={`${profitLabel(totals, selectedPlatform)} per delivery`} value={money(totals.perDelivery)} />}
        {data.platforms.filter(row => earnings.some(entry => entry.platform_id === row.id)).map(row =>
          <Detail key={row.id} label={row.name} value={money(earnings.filter(entry => entry.platform_id === row.id).reduce((sum, item) => sum + income(item), 0))} />)}
      </Card>
      <Card>
        <Text style={styles.section}>Income</Text>
        {incomeFields.map(field => <Detail key={field} label={lineLabels[field]} value={money(earnings.reduce((sum, row) => sum + row[field], 0))} />)}
        {earnings.map(entry => <View key={entry.id} style={styles.divider}><TransactionLine account={data} entry={entry} kind="earning" /></View>)}
      </Card>
      <Card><Text style={styles.section}>Expenses</Text>
        {expense.length ? expense.map(entry => <View key={entry.id} style={styles.divider}><TransactionLine account={data} entry={entry} kind="expense" /></View>)
          : <Text style={styles.muted}>No expenses recorded for this day.</Text>}
      </Card>
    </>}
    <View style={styles.wrap}>
      <Button label="Earnings history" tone="secondary" onPress={() => router.push('/earnings')} />
      <Button label="Expense history" tone="secondary" onPress={() => router.push('/expenses')} />
    </View>
  </Page>
}
export function DayRoute() { return <AccountGate><DayDetail /></AccountGate> }
