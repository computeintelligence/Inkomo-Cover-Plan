import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { brandAsset } from "@/lib/brandAssets";

// Layouts
import { MemberSessionProvider } from '@/lib/MemberSessionContext';
import MemberLayout from '@/components/layout/MemberLayout';
import AdminLayout from '@/components/layout/AdminLayout';
import BranchLayout from '@/components/layout/BranchLayout';

// Public
import Landing from '@/pages/Landing';
import MemberLanding from '@/pages/MemberLanding';
import BranchLanding from '@/pages/BranchLanding';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import Terms from '@/pages/Terms';

import MemberLogin from '@/pages/MemberLogin';

// Member pages
import MemberDashboard from '@/pages/MemberDashboard';
import Claims from '@/pages/Claims';
import Benefits from '@/pages/Benefits';
import Messages from '@/pages/Messages';
import Profile from '@/pages/Profile';
import MemberCard from '@/pages/MemberCard';
import Livestock from '@/pages/Livestock';
import Payments from '@/pages/Payments';
import Savings from '@/pages/Savings';
import PrivacyCentre from '@/pages/PrivacyCentre';
import DeliverySchedule from '@/pages/DeliverySchedule';

// Admin pages
import AdminDashboard from '@/pages/admin/AdminDashboard';
import AdminMembers from '@/pages/admin/AdminMembers';
import AdminClaims from '@/pages/admin/AdminClaims';
import AdminBenefits from '@/pages/admin/AdminBenefits';
import AdminReports from '@/pages/admin/AdminReports';
import AdminBranches from '@/pages/admin/AdminBranches';
import AdminInventory from '@/pages/admin/AdminInventory';
import AdminStokvel from '@/pages/admin/AdminStokvel';
import AdminSavings from '@/pages/admin/AdminSavings';
import AdminPayments from '@/pages/admin/AdminPayments';
import AdminPopia from '@/pages/admin/AdminPopia';
import AdminFsca from '@/pages/admin/AdminFsca';
import AdminPayingMembers from '@/pages/admin/AdminPayingMembers';
import AdminApplicantsRegister from '@/pages/admin/AdminApplicantsRegister';
import AdminAgents from '@/pages/admin/AdminAgents';
import AdminAudit from '@/pages/admin/AdminAudit';
import AdminWhatsApp from '@/pages/admin/AdminWhatsApp';
import AdminBeneficiaries from '@/pages/admin/AdminBeneficiaries';

// Branch portal pages
import { BranchDashboardPage, CowInventoryPage, PointOfSalePage, BranchMembersPage, BranchBeneficiariesPage } from '@/pages/branch/BranchPortalPage';

// Auto dark mode based on system preference
function SystemThemeWatcher() {
  useEffect(() => {
    const apply = (dark) => {
      document.documentElement.classList.toggle('dark', dark);
    };
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    apply(mq.matches);
    mq.addEventListener('change', (e) => apply(e.matches));
    return () => mq.removeEventListener('change', (e) => apply(e.matches));
  }, []);
  return null;
}

const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2 } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
};

function AnimatedRoutes({ children }) {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div key={location.pathname} variants={pageVariants} initial="initial" animate="animate" exit="exit" style={{ display: 'contents' }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="bg-white rounded-2xl p-3 shadow">
            <img
              src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
              alt="Inkomo"
              className="h-12 w-auto object-contain"
            />
          </div>
          <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  return (
    <AnimatedRoutes>
    <Routes>
      {/* Public landing pages */}
      <Route path="/" element={<Landing />} />
      <Route path="/member" element={<MemberLanding />} />
      <Route path="/member-login" element={<MemberLogin />} />
      <Route path="/branch/:branchId" element={<BranchLanding />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/terms" element={<Terms />} />

      {/* Member routes */}
      <Route element={<MemberLayout />}>
        <Route path="/dashboard" element={<MemberDashboard />} />
        <Route path="/claims" element={<Claims />} />
        <Route path="/benefits" element={<Benefits />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/card" element={<MemberCard />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/livestock" element={<Livestock />} />
        <Route path="/savings" element={<Savings />} />
        <Route path="/delivery" element={<DeliverySchedule />} />
        <Route path="/privacy-centre" element={<PrivacyCentre />} />
      </Route>

      {/* Admin routes */}
      <Route element={<AdminLayout />}>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/members" element={<AdminMembers />} />
        <Route path="/admin/claims" element={<AdminClaims />} />
        <Route path="/admin/benefits" element={<AdminBenefits />} />
        <Route path="/admin/reports" element={<AdminReports />} />
        <Route path="/admin/branches" element={<AdminBranches />} />
        <Route path="/admin/inventory" element={<AdminInventory />} />
        <Route path="/admin/delivery" element={<DeliverySchedule isAdmin />} />
        <Route path="/admin/stokvel" element={<AdminStokvel />} />
        <Route path="/admin/savings" element={<AdminSavings />} />
        <Route path="/admin/payments" element={<AdminPayments />} />
        <Route path="/admin/popia" element={<AdminPopia />} />
        <Route path="/admin/fsca" element={<AdminFsca />} />
        <Route path="/admin/paying-members" element={<AdminPayingMembers />} />
        <Route path="/admin/applicants" element={<AdminApplicantsRegister />} />
        <Route path="/admin/agents" element={<AdminAgents />} />
        <Route path="/admin/beneficiaries" element={<AdminBeneficiaries />} />
        <Route path="/admin/audit" element={<AdminAudit />} />
        <Route path="/admin/whatsapp" element={<AdminWhatsApp />} />
      </Route>

      {/* Branch portal routes */}
      <Route path="/branch-portal/:branchId" element={<BranchLayout />}>
        <Route path="dashboard" element={<BranchDashboardPage />} />
        <Route path="inventory" element={<CowInventoryPage />} />
        <Route path="pos" element={<PointOfSalePage />} />
        <Route path="members" element={<BranchMembersPage />} />
        <Route path="beneficiaries" element={<BranchBeneficiariesPage />} />
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </AnimatedRoutes>
  );
};


function App() {
  return (
    <AuthProvider>
      <MemberSessionProvider>
        <QueryClientProvider client={queryClientInstance}>
          <Router>
            <SystemThemeWatcher />
            <AuthenticatedApp />
          </Router>
          <Toaster />
        </QueryClientProvider>
      </MemberSessionProvider>
    </AuthProvider>
  )
}

export default App