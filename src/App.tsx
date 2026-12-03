import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ComplaintBoardPage } from './pages/ComplaintBoardPage';
import { LandingPage } from './pages/LandingPage';
import { MyComplaintsPage } from './pages/MyComplaintsPage';
import { RaiseConcernPage } from './pages/RaiseConcernPage';
import { ServiceUnavailablePage } from './pages/ServiceUnavailablePage';
import { SignInPage } from './pages/SignInPage';
import type { RouteKey } from './types';

function routeFromPath(pathname: string): RouteKey {
  const clean = pathname.replace(/\/+$/, '') || '/';
  switch (clean) {
    case '/board':
    case '/complaints':
      return 'board';
    case '/submit':
    case '/raise':
      return 'submit';
    case '/my-complaints':
      return 'my-complaints';
    case '/admin':
      return 'admin';
    case '/sign-in':
    case '/signin':
      return 'sign-in';
    case '/access-denied':
      return 'access-denied';
    case '/unavailable':
      return 'unavailable';
    default:
      return 'landing';
  }
}

function pathFromRoute(route: RouteKey): string {
  switch (route) {
    case 'board':
      return '/board';
    case 'submit':
      return '/submit';
    case 'my-complaints':
      return '/my-complaints';
    case 'admin':
      return '/admin';
    case 'sign-in':
      return '/sign-in';
    case 'access-denied':
      return '/access-denied';
    case 'unavailable':
      return '/unavailable';
    default:
      return '/';
  }
}

function PortalRouter() {
  const { refreshBootstrap } = useAuth();
  const [route, setRoute] = useState<RouteKey>(() => routeFromPath(window.location.pathname));
  const [redirectAfterLogin, setRedirectAfterLogin] = useState<RouteKey | undefined>(undefined);
  const [previousRoute, setPreviousRoute] = useState<RouteKey>('landing');

  useEffect(() => {
    const onPopState = () => {
      setRoute(routeFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (next: RouteKey) => {
      if (next === 'sign-in' && route !== 'sign-in' && route !== 'access-denied' && route !== 'unavailable') {
        if (route === 'submit' || route === 'my-complaints' || route === 'admin') {
          setRedirectAfterLogin(route);
        } else {
          setRedirectAfterLogin(undefined);
        }
      } else if (next !== 'sign-in') {
        setRedirectAfterLogin(undefined);
      }

      if (next === 'unavailable' && route !== 'unavailable') {
        setPreviousRoute(route);
      }

      const targetPath = pathFromRoute(next);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [route]
  );

  const handleRetryUnavailable = useCallback(async () => {
    await refreshBootstrap();
    navigate(previousRoute === 'unavailable' ? 'landing' : previousRoute);
  }, [navigate, previousRoute, refreshBootstrap]);

  switch (route) {
    case 'board':
      return <ComplaintBoardPage onNavigate={navigate} />;
    case 'submit':
      return <RaiseConcernPage onNavigate={navigate} />;
    case 'my-complaints':
      return <MyComplaintsPage onNavigate={navigate} />;
    case 'admin':
      return <AdminDashboardPage onNavigate={navigate} />;
    case 'sign-in':
      return <SignInPage onNavigate={navigate} redirectAfterLogin={redirectAfterLogin} />;
    case 'access-denied':
      return <AccessDeniedPage onNavigate={navigate} />;
    case 'unavailable':
      return <ServiceUnavailablePage onNavigate={navigate} onRetry={handleRetryUnavailable} />;
    case 'landing':
    default:
      return <LandingPage onNavigate={navigate} />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <PortalRouter />
    </AuthProvider>
  );
}
