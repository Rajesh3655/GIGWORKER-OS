import { Tabs } from 'expo-router'
import { AccountGate } from '@/components/account-gate'
import { Icon, c, type IconName } from '@/components/ui'

const routes = [
  ['index', 'Home', 'home-outline'], ['calendar', 'Calendar', 'calendar-outline'],
  ['earnings', 'Earnings', 'trending-up-outline'], ['expenses', 'Expenses', 'receipt-outline'],
  ['insights', 'Insights', 'bar-chart-outline'],
] as const

export default function TabsLayout() {
  return <AccountGate><Tabs screenOptions={{
    headerShown: false, tabBarActiveTintColor: c.forest, tabBarInactiveTintColor: c.muted,
    tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, minHeight: 58 },
    tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
  }}>{routes.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{
    title, tabBarAccessibilityLabel: title, tabBarIcon: ({ color, size }) => <Icon name={icon as IconName} color={color} size={size} />,
  }} />)}</Tabs></AccountGate>
}
