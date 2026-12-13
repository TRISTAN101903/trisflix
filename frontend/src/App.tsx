import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Footer from './components/Footer';
import Intro from './components/Intro';
import MobileNav from './components/MobileNav';
import Navbar from './components/Navbar';
import { useAuth } from './context/AuthContext';
import AuthPage from './pages/AuthPage';
import BrowsePage from './pages/BrowsePage';
import HistoryPage from './pages/HistoryPage';
import HomePage from './pages/HomePage';
import MovieDetailPage from './pages/MovieDetailPage';
import MyListPage from './pages/MyListPage';
import WatchPage from './pages/WatchPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function Page({ children }: { children: ReactNode }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
    >
      {children}
    </motion.main>
  );
}

export default function App() {
  const location = useLocation();
  const immersive = location.pathname.startsWith('/watch/');
  const authScreen = location.pathname === '/login' || location.pathname === '/register';

  return (
    <>
      <Intro />
      <ScrollToTop />
      {!immersive && !authScreen && <Navbar />}
      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={location.pathname.split('/')[1] || 'home'}>
          <Route path="/" element={<Page><HomePage /></Page>} />
          <Route path="/browse" element={<Page><BrowsePage /></Page>} />
          <Route path="/movie/:id" element={<Page><MovieDetailPage /></Page>} />
          <Route path="/watch/:id" element={<WatchPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/my-list" element={<RequireAuth><Page><MyListPage /></Page></RequireAuth>} />
          <Route path="/history" element={<RequireAuth><Page><HistoryPage /></Page></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
      {!immersive && !authScreen && <Footer />}
      {!authScreen && <MobileNav />}
    </>
  );
}
