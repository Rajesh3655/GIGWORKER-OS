import { useState } from 'react'
import { Image, Text, View, useWindowDimensions } from 'react-native'
import { router } from 'expo-router'
import Animated, { FadeIn } from 'react-native-reanimated'
import { goEntry } from '@/components/account-gate'
import { Metric, Metrics, Trend, profitLabel } from '@/components/financial'
import { Button, Card, Chips, Empty, Field, Heading, Icon, Notice, Page, c, styles } from '@/components/ui'
import { addMonths, bounds, dateLabel, isDate, today } from '@/lib/dates'
import { daily, money, summarize } from '@/lib/finance'
import { platformName, useAccount } from '@/lib/ledger'
import { type Range, period, ranges, report, reportCSV, reportHtml } from '@/lib/report'
import { sharePDF, shareText } from '@/lib/share'
import { Detail } from './calendar'
import { TransactionLine } from './ledger'

function useRange(initial: Range) {
  const current = today()
  const [range, setRange] = useState<Range>(initial)
  const [start, setStart] = useState(current.slice(0, 7) + '-01')
  const [end, setEnd] = useState(current)
  const invalid = range === 'custom' && (!isDate(start) || !isDate(end) || start > end || end > current)
  return {
    current, range, setRange, start, setStart, end, setEnd, invalid,
    dates: range === 'custom' && !invalid ? { start, end } : period(current, range === 'custom' ? initial === 'custom' ? 'month' : initial : range),
  }
}

function RangeControl({ selection, reportOnly }: { selection: ReturnType<typeof useRange>; reportOnly?: boolean }) {
  return <>
    <Chips value={selection.range} onChange={selection.setRange}
      options={reportOnly ? ranges.filter(([key]) => ['week', 'month', 'previous', 'custom'].includes(key)) : ranges.filter(([key]) => key !== 'week')} />
    {selection.range === 'custom' && <Card>
      <Field label="Start date (YYYY-MM-DD)" value={selection.start} onChangeText={selection.setStart} maxLength={10} />
      <Field label="End date (YYYY-MM-DD)" value={selection.end} onChangeText={selection.setEnd} maxLength={10} />
      {selection.invalid && <Notice warning>Enter a valid range ending no later than today.</Notice>}
    </Card>}
  </>
}

export function Home() {
  const { data } = useAccount()
  const selection = useRange('today')
  const wide = useWindowDimensions().width > 720
  if (!data) return null
  const { current, dates } = selection
  const { days, total, categoryExpenses } = report(data, dates.start, dates.end)
  const monthStart = bounds(current, 'month').start
  const monthly = report(data, monthStart, current).total
  const weekly = report(data, bounds(current, 'week').start, current).total
  const todayTotal = report(data, current, current).total
  const transactions = [
    ...data.earnings.map(entry => ({ kind: 'earning' as const, entry })),
    ...data.expenses.map(entry => ({ kind: 'expense' as const, entry })),
  ].sort((a, b) => b.entry.work_date.localeCompare(a.entry.work_date)).slice(0, 5)
  const target = data.profile?.savings_target
  const dailyTarget = data.profile?.daily_target
  const name = data.profile?.full_name.trim().split(/\s+/)[0]
  return <Page>
    <View style={styles.between}>
      <View style={styles.row}><Image source={require('../assets/icon.png')} style={{ width: 34, height: 34, borderRadius: 8 }} />
        <Text style={{ color: c.forest, fontSize: 17, fontWeight: '800' }}>GigWorker OS</Text></View>
      <Button label="Profile" icon="person-circle-outline" tone="secondary" onPress={() => router.push('/settings')} />
    </View>
    <Heading title={`Hi, ${name ?? 'there'}`} subtitle={dateLabel(current, { weekday: 'long', day: 'numeric', month: 'long' })} />
    <RangeControl selection={selection} />
    {!selection.invalid && <Animated.View entering={FadeIn.duration(180)} style={{ gap: 16 }}>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 13 }}>
        <View style={{ flex: wide ? 2 : undefined, backgroundColor: c.forest, borderRadius: 20, padding: 22, gap: 14 }}>
          <View style={styles.between}><Text style={{ color: c.lime, fontSize: 14, fontWeight: '800' }}>{profitLabel(total)}</Text>
            <Icon name="wallet-outline" color={c.lime} size={23} /></View>
          <Text style={{ color: c.white, fontSize: 47, letterSpacing: -2, fontWeight: '800' }}
            adjustsFontSizeToFit numberOfLines={1}>{days.length ? money(total.profit) : '—'}</Text>
          <Text style={{ color: '#d6e7d9', fontSize: 13 }}>
            {days.length ? total.actual ? 'Based on reviewed workdays with recorded expenses.' : 'Review expenses in the calendar to confirm your profit.' : 'Log your earnings and expenses to see your take-home pay.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 25, borderTopWidth: 1, borderColor: '#48715f', paddingTop: 11 }}>
            <View><Text style={{ color: '#d6e7d9', fontSize: 12 }}>Earnings</Text><Text style={{ color: c.white, fontWeight: '800', fontSize: 20 }}>{money(total.earnings)}</Text></View>
            <View><Text style={{ color: '#d6e7d9', fontSize: 12 }}>Expenses</Text><Text style={{ color: c.white, fontWeight: '800', fontSize: 20 }}>{money(total.expenses)}</Text></View>
          </View>
        </View>
        <View style={{ flex: wide ? 1 : undefined, flexDirection: wide ? 'column' : 'row', gap: 9 }}>
          <Metric label="This week’s earnings" value={money(weekly.earnings)} />
          <Metric label="This month’s earnings" value={money(monthly.earnings)} />
        </View>
      </View>
      <View style={styles.wrap}>
        <Button label="Add earnings" icon="add" onPress={() => goEntry('earning')} />
        <Button label="Add expense" icon="receipt-outline" tone="secondary" onPress={() => goEntry('expense')} />
        <Button label="Open calendar" icon="calendar-outline" tone="plain" onPress={() => router.push('/calendar')} />
      </View>
      {!!dailyTarget && <Card><Text style={styles.section}>Daily earnings goal</Text><Detail label="Today’s earnings" value={`${money(todayTotal.earnings)} / ${money(dailyTarget)}`} /></Card>}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
        <View style={{ flex: 1 }}><Trend days={days} title="Earnings and expenses" /></View>
        <Card style={{ flex: wide ? 0.7 : undefined }}>
          <Text style={styles.section}>Work summary</Text>
          <Detail label="Active platforms" value={String(data.platforms.filter(row => row.enabled).length)} />
          <Detail label="Working hours" value={(total.minutes / 60).toFixed(1)} />
          {total.best && <Detail label="Best earning day" value={`${dateLabel(total.best.date)} · ${money(total.best.earnings)}`} />}
          {!!target && <Detail label="Estimated savings this month" value={monthly.savings === null ? 'Awaiting review' : `${money(monthly.savings)} / ${money(target)}`} />}
          {categoryExpenses.length > 0 && <Text style={styles.label}>Top expenses</Text>}
          {categoryExpenses.slice(0, 4).map(([label, value]) => <Detail key={label} label={label} value={money(value)} />)}
        </Card>
      </View>
      {transactions.length ? <Card><Text style={styles.section}>Recent transactions</Text>
        {transactions.map(({ kind, entry }) => <View key={entry.id} style={styles.divider}><TransactionLine account={data} kind={kind} entry={entry} /></View>)}
      </Card> : <Empty title="Your ledger is empty" details="Add an earnings entry or an expense to start tracking your work." />}
    </Animated.View>}
  </Page>
}

export function Insights() {
  const { data } = useAccount()
  const selection = useRange('month')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  if (!data) return null
  const { dates, current } = selection
  const numbers = report(data, dates.start, dates.end)
  const { total } = numbers
  const last = bounds(addMonths(current, -1), 'month')
  const previous = report(data, last.start, last.end)
  const thisMonth = report(data, bounds(current, 'month').start, current)
  async function exportReport(format: 'csv' | 'pdf') {
    if (!data || working) return
    setWorking(true)
    setMessage('')
    try {
      const name = (id: string | null) => platformName(data, id)
      if (format === 'csv') await shareText(`gigworker-${dates.start}-${dates.end}.csv`, reportCSV(numbers, name), 'text/csv')
      else await sharePDF(reportHtml(numbers, dates.start, dates.end, name))
    } catch { setMessage('We couldn’t export this report. Try again.') }
    finally { setWorking(false) }
  }
  return <Page>
    <Heading title="Insights" subtitle="Compare earnings, work costs and profit over time." />
    <RangeControl selection={selection} reportOnly />
    {!selection.invalid && <>
      <Metrics total={total} />
      <View style={styles.wrap}>
        <Button label="Export CSV" icon="download-outline" tone="secondary" disabled={working} onPress={() => { void exportReport('csv') }} />
        <Button label="Print or share PDF" icon="document-outline" tone="secondary" disabled={working} onPress={() => { void exportReport('pdf') }} />
        <Button label="Finance assistant" icon="chatbubble-outline" tone="plain" onPress={() => router.push('/settings?section=assistant')} />
      </View>
      {!!message && <Notice warning>{message}</Notice>}
      <Trend days={numbers.days} />
      <Card>
        <Text style={styles.section}>Profit analysis</Text>
        <Detail label="Incentives" value={money(total.incentives)} />
        <Detail label="Working days" value={String(total.working)} />
        <Detail label="Working hours" value={(total.minutes / 60).toFixed(1)} />
        <Detail label="Average earnings per active date" value={money(total.averageIncome)} />
        <Detail label={`Average ${profitLabel(total).toLowerCase()} per active date`} value={money(total.averageProfit)} />
        {total.perHour !== null && <Detail label={`${profitLabel(total)} per hour`} value={money(total.perHour)} />}
        {total.expensePercentage !== null && <Detail label="Expenses as share of earnings" value={`${total.expensePercentage}%`} />}
        {total.best && <Detail label="Best earning date" value={`${dateLabel(total.best.date)} · ${money(total.best.earnings)}`} />}
        {previous.days.length > 0 && <Detail label="This month to date vs prior full month" value={money(thisMonth.total.earnings - previous.total.earnings)} />}
      </Card>
      <Card><Text style={styles.section}>Platform comparison</Text>
        <Text style={styles.muted}>Platform margins include only expenses assigned to that platform.</Text>
        {data.platforms.map(platform => {
          const selected = daily(data, dates.start, dates.end, platform.id)
          if (!selected.length) return null
          const subtotal = summarize(selected)
          return <View key={platform.id} style={{ gap: 4 }}>
            <Detail label={platform.name} value={money(subtotal.earnings)} />
            <Text style={styles.small}>Assigned expenses {money(subtotal.expenses)} · Margin {money(subtotal.profit)}</Text>
          </View>
        })}
        <Detail label="Shared expenses" value={money(numbers.expenses.filter(row => !row.platform_id).reduce((sum, row) => sum + row.amount, 0))} />
      </Card>
      <Card><Text style={styles.section}>Expenses by category</Text>
        {numbers.categoryExpenses.length ? numbers.categoryExpenses.map(([label, value]) => <Detail key={label} label={label} value={money(value)} />)
          : <Text style={styles.muted}>There are no recorded expenses for this range.</Text>}
      </Card>
    </>}
  </Page>
}
