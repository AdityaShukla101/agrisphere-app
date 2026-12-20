import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Cpu,
  Droplets,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Settings,
  Sprout,
  X,
} from 'lucide-react';
import type { PageRoute, UserProfile } from '../types.ts';

interface LayoutProps {
  activeRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  user: UserProfile;
  activeAlertCount: number;
  selectedFarmName?: string;
  onSimulateRefresh: () => Promise<void>;
  simulating: boolean;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: PageRoute; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'farms', label: 'My Farms', icon: MapPin },
      { id: 'environment', label: 'Environment', icon: Activity },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'devices', label: 'Connected Devices', icon: Cpu },
      { id: 'irrigation', label: 'Irrigation', icon: Droplets },
      { id: 'crops', label: 'Crop Profiles', icon: Sprout },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { id: 'assistant', label: 'AI Farm Assistant', icon: Bot },
      { id: 'alerts', label: 'Alerts', icon: Bell },
      { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<PageRoute, string> = {
  dashboard: 'Dashboard',
  farms: 'My Farms',
  'farm-detail': 'Farm Details',
  devices: 'Connected Devices',
  environment: 'Environmental Monitoring',
  irrigation: 'Smart Irrigation',
  crops: 'Crop Management',
  assistant: 'AI Farm Assistant',
  alerts: 'Alerts & Notifications',
  analytics: 'Analytics & Reports',
  settings: 'Settings',
};

export function AppLayout({
  activeRoute,
  onNavigate,
  user,
  activeAlertCount,
  selectedFarmName,
  onSimulateRefresh,
  simulating,
  onSignOut,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (route: PageRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#e3e8e3]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-[#e8ece8]">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-800 text-white">
            <Leaf className="h-4 w-4" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-forest-950 whitespace-nowrap">
            AgriSphere
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-2 text-stone-600 hover:text-stone-900 rounded-md"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-xs font-medium text-stone-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeRoute === item.id ||
                  (item.id === 'farms' && activeRoute === 'farm-detail');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-forest-50 text-forest-800'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'alerts' && activeAlertCount > 0 && (
                      <span className="font-mono text-xs font-semibold tabular-nums text-red-700">
                        {activeAlertCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[#e8ece8] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium text-stone-900 truncate">
              {user.displayName || 'Grower'}
            </div>
            <div className="text-xs text-stone-500 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            className="p-2 text-stone-500 hover:text-red-700 hover:bg-stone-100 rounded-lg transition-colors shrink-0"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f7f5] text-[#16221b] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-stone-950/35"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-[82vw] h-full shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#e3e8e3] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-stone-600 hover:text-stone-900 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-stone-500 hidden sm:inline whitespace-nowrap">
                AgriSphere
              </span>
              <span className="text-stone-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-forest-950 truncate">
                {activeRoute === 'farm-detail' && selectedFarmName
                  ? selectedFarmName
                  : ROUTE_TITLES[activeRoute]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSimulateRefresh()}
              disabled={simulating}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#d6ddd6] bg-white text-xs font-medium text-forest-900 hover:bg-forest-50 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${simulating ? 'animate-spin' : ''}`} />
              <span>{simulating ? 'Simulating...' : 'New Simulated Cycle'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
