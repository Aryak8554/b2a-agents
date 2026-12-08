import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import AlertsScreen from '../screens/AlertsScreen';
import CaseFormScreen from '../screens/CaseFormScreen';
import CompletionCertificateScreen from '../screens/CompletionCertificateScreen';
import CustomerDetailScreen from '../screens/CustomerDetailScreen';
import CustomersScreen from '../screens/CustomersScreen';
import DashboardScreen from '../screens/DashboardScreen';
import LoginScreen from '../screens/LoginScreen';
import MpinScreen from '../screens/MpinScreen';
import PaymentsScreen from '../screens/PaymentsScreen';
import ReportsScreen from '../screens/ReportsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { colors } from '../theme';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.navy },
};

function MainTabs() {
  const { customers } = useData();
  const dueSoonCount = customers.filter((c) => c.dueSoon).length;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: colors.line,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarIcon: ({ color, size, focused }) => {
          const map = {
            Dashboard: focused ? 'home' : 'home-outline',
            Customers: focused ? 'briefcase' : 'briefcase-outline',
            Alerts: focused ? 'logo-whatsapp' : 'logo-whatsapp',
            Reports: focused ? 'bar-chart' : 'bar-chart-outline',
            Settings: focused ? 'settings' : 'settings-outline',
          };
          return <Ionicons name={map[route.name] || 'ellipse'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Customers" component={CustomersScreen} options={{ title: 'Cases' }} />
      <Tab.Screen
        name="Alerts"
        component={AlertsScreen}
        options={{
          title: '2d Alerts',
          tabBarBadge: dueSoonCount > 0 ? dueSoonCount : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.whatsapp, color: '#fff', fontSize: 11 },
        }}
      />
      <Tab.Screen name="Reports" component={ReportsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

function AppStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
      <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} options={{ title: 'Case Details' }} />
      <Stack.Screen
        name="CaseForm"
        component={CaseFormScreen}
        options={({ route }) => ({
          title: route.params?.id ? 'Edit Loan Case' : 'Add Loan Case',
        })}
      />
      <Stack.Screen name="Payments" component={PaymentsScreen} options={{ title: 'Payments' }} />
      <Stack.Screen
        name="CompletionCertificate"
        component={CompletionCertificateScreen}
        options={{ title: 'Completion Certificate' }}
      />
    </Stack.Navigator>
  );
}

export default function RootNav() {
  const { ready, session, unlocked } = useAuth();
  const { dbReady } = useData();

  if (!ready || !dbReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.navy }}>
        <ActivityIndicator color={colors.gold} size="large" />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!session ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : !unlocked ? (
          <Stack.Screen name="Mpin" component={MpinScreen} />
        ) : (
          <Stack.Screen name="Main" component={AppStack} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
