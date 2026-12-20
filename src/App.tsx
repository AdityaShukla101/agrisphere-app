import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { AppLayout } from './components/AppLayout.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { FarmsPage } from './pages/FarmsPage.tsx';
import { FarmDetailPage } from './pages/FarmDetailPage.tsx';
import { DevicesPage } from './pages/DevicesPage.tsx';
import { EnvironmentPage } from './pages/EnvironmentPage.tsx';
import { IrrigationPage } from './pages/IrrigationPage.tsx';
import { CropsPage } from './pages/CropsPage.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { AlertsPage } from './pages/AlertsPage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import type { PageRoute, WorkspaceData } from './types.ts';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [route, setRoute] = useState<PageRoute>('dashboard');
  const [selectedFarmId, setSelectedFarmId] = useState<number | null>(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setWorkspace(null);
        setWorkspaceError(null);
      }
    });
    return () => unsub();
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const res = await authFetch('/api/bootstrap');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load farm workspace.');
      }
      setWorkspace(json as WorkspaceData);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to connect to AgriSphere backend.',
      );
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (firebaseUser) {
      loadWorkspace();
    }
  }, [firebaseUser, loadWorkspace]);

  const handleSimulateRefresh = async () => {
    setSimulating(true);
    try {
      const res = await authFetch('/api/simulate/tick', { method: 'POST' });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || 'Simulation failed.');
      }
      await loadWorkspace();
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setRoute('dashboard');
    setSelectedFarmId(null);
  };

  const handleOpenFarm = (farmId: number) => {
    setSelectedFarmId(farmId);
    setRoute('farm-detail');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f7f5] text-sm text-stone-600">
        Initializing AgriSphere...
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginPage onSuccess={() => {}} />;
  }

  if (!workspace && loadingWorkspace) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f7f5] text-sm text-stone-600">
        Loading your farms and sensor history...
      </div>
    );
  }

  if (!workspace && workspaceError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f7f5] p-6">
        <div className="max-w-md w-full bg-white border border-[#e3e8e3] rounded-xl p-6 space-y-4 text-center">
          <h1 className="font-display text-xl font-bold text-forest-950">
            Could not load workspace
          </h1>
          <p className="text-sm text-stone-600">{workspaceError}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={loadWorkspace}
              className="px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 rounded-lg border border-[#d6ddd6] text-sm font-medium text-stone-700"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!workspace) return null;

  const selectedFarm = workspace.farms.find((f) => f.id === selectedFarmId) ?? workspace.farms[0];
  const activeAlertCount = workspace.alerts.filter((a) => a.status === 'active').length;

  return (
    <AppLayout
      activeRoute={route}
      onNavigate={(r) => setRoute(r)}
      user={workspace.user}
      activeAlertCount={activeAlertCount}
      selectedFarmName={selectedFarm?.name}
      onSimulateRefresh={handleSimulateRefresh}
      simulating={simulating}
      onSignOut={handleSignOut}
    >
      {workspaceError && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {workspaceError}
        </div>
      )}

      {route === 'dashboard' && (
        <DashboardPage
          data={workspace}
          onNavigate={setRoute}
          onOpenFarm={handleOpenFarm}
        />
      )}
      {route === 'farms' && (
        <FarmsPage
          data={workspace}
          onRefresh={loadWorkspace}
          onOpenFarm={handleOpenFarm}
        />
      )}
      {route === 'farm-detail' && selectedFarm && (
        <FarmDetailPage
          farm={selectedFarm}
          data={workspace}
          onBack={() => setRoute('farms')}
          onRefresh={loadWorkspace}
        />
      )}
      {route === 'devices' && (
        <DevicesPage data={workspace} onRefresh={loadWorkspace} />
      )}
      {route === 'environment' && <EnvironmentPage data={workspace} />}
      {route === 'irrigation' && (
        <IrrigationPage data={workspace} onRefresh={loadWorkspace} />
      )}
      {route === 'crops' && (
        <CropsPage data={workspace} onRefresh={loadWorkspace} />
      )}
      {route === 'assistant' && <AssistantPage data={workspace} />}
      {route === 'alerts' && (
        <AlertsPage data={workspace} onRefresh={loadWorkspace} />
      )}
      {route === 'analytics' && <AnalyticsPage data={workspace} />}
      {route === 'settings' && (
        <SettingsPage data={workspace} onRefresh={loadWorkspace} />
      )}
    </AppLayout>
  );
}
