import { Text, View } from 'react-native'
import { Card, c, styles } from './ui'
import { type Day, type summarize, money } from '@/lib/finance'
import { dateLabel } from '@/lib/dates'

type Total = ReturnType<typeof summarize>
export function profitLabel(total: { actual: boolean }, platform = '') {
  return platform ? 'Platform margin' : total.actual ? 'Actual profit' : 'Provisional profit'
}

export function Metrics({ total, platform }: { total: Total; platform?: string }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
    <Metric label="Earnings" value={money(total.earnings)} />
    <Metric label="Expenses" value={money(total.expenses)} />
    <Metric label={profitLabel(total, platform)} value={money(total.profit)} />
  </View>
}

export function Metric({ label, value }: { label: string; value: string }) {
  return <Card style={{ flexGrow: 1, flexBasis: 105, gap: 6, padding: 12 }}>
    <Text style={styles.small}>{label}</Text>
    <Text style={[styles.amount, { fontSize: 20 }]} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
  </Card>
}

const series = [
  ['earnings', 'Earnings', c.green], ['expenses', 'Expenses', '#b47a38'], ['profit', 'Profit / margin', '#7e9f62'],
] as const

export function Trend({ days, title = 'Daily trend' }: { days: Day[]; title?: string }) {
  const visible = days.slice(-31)
  const scale = Math.max(1, ...visible.flatMap(day => [Math.abs(day.earnings), day.expenses, Math.abs(day.profit)]))
  return <Card>
    <Text style={styles.section}>{title}</Text>
    {visible.length ? <>
      <View style={styles.wrap}>{series.map(([key, label, color]) => <View key={key} style={[styles.row, { gap: 4 }]}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} /><Text style={styles.small}>{label}</Text>
      </View>)}</View>
      <View style={{ flexDirection: 'row', gap: 3, height: 115 }}>
        {visible.map(day => <View accessible accessibilityLabel={`${dateLabel(day.date)}, earnings ${money(day.earnings)}, expenses ${money(day.expenses)}, ${day.actual ? 'actual' : 'provisional'} result ${money(day.profit)}`}
          key={day.date} style={{ flex: 1, gap: 2, flexDirection: 'row', alignItems: 'flex-end' }}>
          {series.map(([key, , color]) => <View key={key} style={{
            flex: 1, minWidth: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3,
            height: `${Math.abs(day[key]) / scale * 100}%`,
            backgroundColor: day[key] < 0 ? c.danger : color, opacity: key === 'profit' && !day.actual ? 0.55 : 1,
          }} />)}
        </View>)}
      </View>
      <View style={[styles.between, styles.divider, { paddingTop: 7 }]}>
        <Text style={styles.small}>{dateLabel(visible[0].date)}</Text>
        {visible.length > 1 && <Text style={styles.small}>{dateLabel(visible[visible.length - 1].date)}</Text>}
      </View>
      <Text style={styles.small}>Red indicates a negative value. Lighter profit bars are provisional.</Text>
    </> : <Text style={styles.muted}>Daily earnings and expenses will appear here after you log a transaction.</Text>}
  </Card>
}
