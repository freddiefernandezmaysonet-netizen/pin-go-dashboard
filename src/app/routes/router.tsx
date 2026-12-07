import "../../pages/properties/PropertyCalendarResponsive.css";
/* eslint-disable react-refresh/only-export-components -- Router modules intentionally export route configuration alongside route components. */
import { lazy, Suspense, type ReactElement, type ReactNode } from "react";
import { createBrowserRouter, Navigate, useParams, useLocation } from "react-router-dom";
import { AppShell } from "../layout/AppShell";
import { OverviewPage } from "../../pages/overview/OverviewPage";
import { ReservationsPage } from "../../pages/reservations/ReservationsPage";
import { ReservationDetailPage } from "../../pages/reservation-detail/ReservationDetailPage";
import { ManualReservationDateChangePanel } from "../../components/reservations/ManualReservationDateChangePanel";
import { LocksPage } from "../../pages/locks/LocksPage";
import { AccessPage } from "../../pages/access/AccessPage";
import { PropertiesPage } from "../../pages/properties/PropertiesPage";
import { PropertyDetailPage } from "../../pages/property-detail/PropertyDetailPage";
import { PropertyEditPage } from "../../pages/properties/PropertyEditPage";
import { HostCalendarPage } from "../../pages/calendar/HostCalendarPage";
import { PropertyCalendarPage } from "../../pages/properties/PropertyCalendarPage";
import { ConnectionCenterPage } from "../../pages/distribution/ConnectionCenterPage";
import { ConnectionCenterFullSyncControl } from "../../components/distribution/ConnectionCenterFullSyncControl";
import { AirbnbConnectionCallbackPage } from "../../pages/distribution/AirbnbConnectionCallbackPage";
import { PropertyCalendarStayRestrictionsPanel } from "../../components/properties/PropertyCalendarStayRestrictionsPanel";
import { LockDetailPage } from "../../pages/lock-detail/LockDetailPage";
import { PmsConnectionsPage } from "../../pages/integrations/PmsConnectionsPage";
import TuyaIntegrationPremiumPage from "../../pages/integrations/TuyaIntegrationPremiumPage";
import TuyaIntegrationPage from "../../pages/integrations/TuyaIntegrationPage";
import ListingsMappingPage from "../../pages/pms/ListingsMappingPage";
import LoginPage from "../../pages/LoginPage";
import SignupPage from "../../pages/auth/SignupPage";
import SignupSuccessPage from "../../pages/auth/SignupSuccessPage";
import OrganizationInvitationPage from "../../pages/auth/OrganizationInvitationPage";
import { RequireCleaner, RequireHost } from "../../auth/RequireCleaner";
import MyCleaningsPage from "../../pages/cleaner/MyCleaningsPage";
import CreatePropertyPage from "../../pages/onboarding/CreatePropertyPage";
import TtlockConnectPage from "../../pages/integrations/TtlockConnectPage";
import NfcSyncPage from "../../pages/dashboard/locks/NfcSyncPage";
import { BillingPage } from "../../pages/dashboard/BillingPage";
import BillingSuccessPage from "../../pages/dashboard/BillingSuccessPage";
import BillingCancelPage from "../../pages/dashboard/BillingCancelPage";
import { HealthCenterPage } from "../../pages/health-center/HealthCenterPage";
import { StaffMembersPage } from "../../pages/staff/StaffMembersPage";
import ForgotPasswordPage from "../../pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "../../pages/auth/ResetPasswordPage";
import DeviceAutomationHistoryPage from "../../pages/DeviceAutomationHistoryPage";
import ApmsDecisionHistoryPage from "../../pages/ApmsDecisionHistoryPage";
import MessagesPage from "../../pages/messages/MessagesPage";
import TeamPage from "../../pages/TeamPage";
import AdminFinancialPage from "../../pages/admin/AdminFinancialPage";
import LandingPage from "../../pages/LandingPage";
import TermsPage from "../../pages/TermsPage";
import PrivacyPage from "../../pages/PrivacyPage";
import GuestBookingTermsPage from "../../pages/GuestBookingTermsPage";
import GuestPrivacyNoticePage from "../../pages/GuestPrivacyNoticePage";
import SupportPolicyPage from "../../pages/SupportPolicyPage";
import BillingPolicyPage from "../../pages/BillingPolicyPage";
import OnboardingPage from "../../pages/OnboardingPage";
import AdminSalesFollowupsPage from "../../pages/admin/AdminSalesFollowupsPage";
import AdminDemoCenterPage from "../../pages/admin/AdminDemoCenterPage";
import AdminStayTimeReviewPage from "../../pages/admin/AdminStayTimeReviewPage";
import AdminBrandingPage from "../../pages/admin/AdminBrandingPage";
import PublicBookingSitePage from "../../pages/public-booking/PublicBookingSitePage";
import PublicPropertyDetailPage from "../../pages/public-booking/PublicPropertyDetailPage";
import PublicBookingSuccessPage from "../../pages/public-booking/PublicBookingSuccessPage";
import PublicBookingCancelPage from "../../pages/public-booking/PublicBookingCancelPage";
import GuestCancellationPage from "../../pages/public-booking/GuestCancellationPage";
import OrganizationSettingsPage from "../../pages/organization/OrganizationSettingsPage";
import OrganizationBrandingReviewPage from "../../pages/organization/OrganizationBrandingReviewPage";
import HostPayoutsExperience from "../../components/payouts/HostPayoutsExperience";
import { useAuth } from "../../auth/AuthProvider";
import { useBrand } from "../../branding/BrandProvider";
import { shouldShowLegacyPmsUi } from "../../lib/dashboardPresentation";
import { reviewsE1Enabled } from "../../lib/reviewsConfig";

const HostCleaningsPage = lazy(() => import("../../pages/host-cleanings/HostCleaningsPage"));
const HostIncidentsPage = lazy(() => import("../../pages/pin-ai/HostIncidentsPage"));
const AdminHaasPage = lazy(() => import("../../pages/admin/AdminHaasPage"));
const AdminPinAIActivationPage = lazy(() => import("../../pages/admin/AdminPinAIActivationPage"));
const AdminHotelSetupsPage = lazy(() => import("../../pages/admin/AdminHotelSetupsPage"));
const HotelsPage = lazy(() => import("../../pages/hotels/HotelsPage"));

const GuestReviewPage = lazy(() => import("../../pages/public-booking/GuestReviewPage"));
const ReputationPage = lazy(() => import("../../pages/reputation/ReputationPage"));
const AdminReviewModerationPage = lazy(() => import("../../pages/admin/AdminReviewModerationPage"));

function ReviewRouteBoundary({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div role="status" style={{ padding: 24 }}>Loading reviews…</div>}>
      {children}
    </Suspense>
  );
}

function RootRedirect() {
  const { user, loading } = useAuth();
  const host = window.location.hostname;
  const { isCustomBrand } = useBrand();
  if (loading) return <p role="status">Cargando / Loading…</p>;
  if (user?.role === "CLEANER") return <Navigate to="/my-cleanings" replace />;
  if (user?.hotelWorkspace?.mode === "HOTEL_ONLY") return <Navigate to="/hotels" replace />;

  if (
    isCustomBrand ||
    host === "app.pin-ngo.com" ||
    host.endsWith(".vercel.app")
  ) {
    return <Navigate to="/overview" replace />;
  }

  return <Navigate to="/home" replace />;
}

function LandingRoute() {
  const { isCustomBrand } = useBrand();
  return isCustomBrand ? <Navigate to="/overview" replace /> : <LandingPage />;
}

function StandardBrandRoute({ children }: { children: ReactElement }) {
  const { isCustomBrand } = useBrand();
  return isCustomBrand ? <Navigate to="/login" replace /> : children;
}

function BrandOrganizationRoute({ children }: { children: ReactElement }) {
  const { brand } = useBrand();
  const { organizationSlug } = useParams();
  const requestedSlug = String(organizationSlug ?? "").trim().toLowerCase();

  if (
    brand.kind === "CUSTOM_BRAND" &&
    requestedSlug !== brand.organizationSlug
  ) {
    return <Navigate to={`/book/${brand.organizationSlug}`} replace />;
  }

  return children;
}

function PlatformAdminRoute({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  return user?.role === "PLATFORM_ADMIN" ? (
    children
  ) : (
    <Navigate to="/overview" replace />
  );
}

function HotelOwnerRoute() {
  const { user } = useAuth();
  return user?.role === "ORG_ADMIN" || user?.role === "ADMIN"
    ? <Suspense fallback={<p role="status">Cargando / Loading…</p>}><HotelsPage /></Suspense>
    : <Navigate to="/overview" replace />;
}

function OrganizationBrandReviewerRoute({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  return user?.role === "ORG_ADMIN" || user?.role === "ADMIN" ? (
    children
  ) : (
    <Navigate to="/overview" replace />
  );
}

function ReviewManagerRoute({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  return user?.role === "ORG_ADMIN" ||
    user?.role === "ADMIN" ||
    user?.role === "PLATFORM_ADMIN" ? (
    children
  ) : (
    <Navigate to="/overview" replace />
  );
}

function OrganizationRoute() {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <OrganizationSettingsPage />
      <HostPayoutsExperience />
    </div>
  );
}

function PropertyDetailRoute() {
  return <PropertyDetailPage />;
}

function PropertyCalendarRoute() {
  const { id } = useParams();
  const location = useLocation();
  return <Navigate replace to={location.hash.includes("mission-control") ? `/properties/${id}/mission-control` : `/calendar?propertyId=${encodeURIComponent(id || "")}`} />;
}

function CalendarDatesRoute() {
  const location = useLocation();
  return <div key={location.pathname + location.search} className="pg-calendar-route" style={{ display: "grid", gap: 20 }}>
    <PropertyCalendarStayRestrictionsPanel />
    <PropertyCalendarPage view="actions" />
  </div>;
}

function ConnectionCenterRoute() {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <ConnectionCenterPage />
      <ConnectionCenterFullSyncControl />
    </div>
  );
}

function ReservationDetailRoute() {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <ManualReservationDateChangePanel />
      <ReservationDetailPage />
    </div>
  );
}

export const router = createBrowserRouter([
  { path: "/my-cleanings", element: <RequireCleaner><MyCleaningsPage /></RequireCleaner> },
 
  {
  path: "/home",
  element: <LandingRoute />,
  },
  {
  path: "/book/:organizationSlug",
  element: (
    <BrandOrganizationRoute>
      <PublicBookingSitePage />
    </BrandOrganizationRoute>
  ),
  },
  {
  path: "/book/:organizationSlug/:propertySlug",
  element: (
    <BrandOrganizationRoute>
      <PublicPropertyDetailPage />
    </BrandOrganizationRoute>
  ),
  },
  {
  path: "/booking/success",
  element: <PublicBookingSuccessPage />,
  },
  {
  path: "/booking/cancel",
  element: <PublicBookingCancelPage />,
  },
  {
  path: "/booking/manage/:guestToken",
  element: <GuestCancellationPage />,
  },
  ...(reviewsE1Enabled
    ? [{ path: "/review", element: <ReviewRouteBoundary><GuestReviewPage /></ReviewRouteBoundary> }]
    : []),
  {
  path: "/",
  element: <RootRedirect />,
  },
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/organization-invitation",
    element: <OrganizationInvitationPage />,
  },
  {
    path: "/signup",
    element: (
      <StandardBrandRoute>
        <SignupPage />
      </StandardBrandRoute>
    ),
  },
  { 
    path: "/legal/terms",
    element: <TermsPage /> 
  },
  { 
    path: "/legal/privacy",
    element: <PrivacyPage /> 
  },
  {
    path: "/legal/guest-booking-terms",
    element: <GuestBookingTermsPage />,
  },
  {
    path: "/legal/guest-privacy",
    element: <GuestPrivacyNoticePage />,
  },
  { 
  path: "/legal/support-policy",
  element: <SupportPolicyPage /> 
  },
  { 
  path: "/legal/billing-policy",
  element: <BillingPolicyPage /> 
  },
  {
    path: "/signup/success",
    element: (
      <StandardBrandRoute>
        <SignupSuccessPage />
      </StandardBrandRoute>
    ),
  },
  {
    path: "/forgot-password",
    element: <ForgotPasswordPage />,
  },
  {
    path: "/reset-password",
    element: <ResetPasswordPage />,
  },

  {
    element: (
      <RequireHost>
        <AppShell />
      </RequireHost>
    ),
    children: [
      { path: "/", element: <Navigate to="/overview" replace /> },
      { path: "/onboarding", element: <OnboardingPage /> },
      { path: "/onboarding/property", element: <CreatePropertyPage /> },
      { path: "/overview", element: <OverviewPage /> },
      { path: "/hotels", element: <HotelOwnerRoute /> },
      { path: "/hotels/:id", element: <HotelOwnerRoute /> },

      { path: "/calendar", element: <HostCalendarPage /> },
      { path: "/calendar/property/:id", element: <CalendarDatesRoute /> },
      { path: "/mission-control", element: <HostCalendarPage mission /> },
      { path: "/properties/:id/mission-control", element: <div className="pg-calendar-route"><PropertyCalendarPage view="mission" /></div> },
      { path: "/properties", element: <PropertiesPage /> },
      { path: "/properties/:id", element: <PropertyDetailRoute /> },
      { path: "/properties/:id/edit", element: <PropertyEditPage /> },
      { path: "/properties/:id/calendar", element: <PropertyCalendarRoute /> },
      { path: "/properties/:id/distribution", element: <ConnectionCenterRoute /> },
      { path: "/distribution/airbnb/callback", element: <AirbnbConnectionCallbackPage /> },
     
      { path: "/locks", element: <LocksPage /> },
      { path: "/locks/nfc-sync", element: <NfcSyncPage /> },
      { path: "/locks/:id", element: <LockDetailPage /> },

      { path: "/reservations", element: <ReservationsPage /> },
      { path: "/reservations/:id", element: <ReservationDetailRoute /> },

      { path: "/access", element: <AccessPage /> },
      { path: "/staff", element: <StaffMembersPage /> },
      { path: "/cleanings", element: <Suspense fallback={<p role="status">Loading cleanings…</p>}><HostCleaningsPage /></Suspense> },
      { path: "/team", element: <TeamPage /> },
      { path: "/organization", element: <OrganizationRoute /> },
      {
        path: "/organization/branding-review",
        element: (
          <OrganizationBrandReviewerRoute>
            <OrganizationBrandingReviewPage />
          </OrganizationBrandReviewerRoute>
        ),
      },
      
      { path: "/health", element: <HealthCenterPage /> },
      { path: "/automation/history", element: <DeviceAutomationHistoryPage /> },
      { path: "/apms/decision-history", element: <ApmsDecisionHistoryPage /> },
      { path: "/messages", element: <MessagesPage /> },
      { path: "/pin-ai/incidents/:reference?", element: <Suspense fallback={<p role="status">Cargando / Loading…</p>}><HostIncidentsPage /></Suspense> },
      ...(reviewsE1Enabled
        ? [{ path: "/reputation", element: <ReviewManagerRoute><ReviewRouteBoundary><ReputationPage /></ReviewRouteBoundary></ReviewManagerRoute> }]
        : []),
           
      { path: "/billing", element: <BillingPage /> },
      { path: "/billing/success", element: <BillingSuccessPage /> },
      { path: "/billing/cancel", element: <BillingCancelPage /> },

      { path: "/admin/haas", element: <PlatformAdminRoute><Suspense fallback={<p role="status">Cargando…</p>}><AdminHaasPage /></Suspense></PlatformAdminRoute> },
      { path: "/admin/hotel-setups", element: <PlatformAdminRoute><Suspense fallback={<p role="status">Cargando / Loading…</p>}><AdminHotelSetupsPage /></Suspense></PlatformAdminRoute> },
      { path: "/admin/stay-time-review", element: <PlatformAdminRoute><AdminStayTimeReviewPage /></PlatformAdminRoute> },
      {
        path: "/admin/pin-ai",
        element: <PlatformAdminRoute><Suspense fallback={<p role="status">Cargando…</p>}><AdminPinAIActivationPage /></Suspense></PlatformAdminRoute>,
      },
      {
        path: "/admin/branding",
        element: (
          <PlatformAdminRoute>
            <AdminBrandingPage />
          </PlatformAdminRoute>
        ),
      },
      ...(reviewsE1Enabled
        ? [{ path: "/admin/review-moderation", element: <PlatformAdminRoute><ReviewRouteBoundary><AdminReviewModerationPage /></ReviewRouteBoundary></PlatformAdminRoute> }]
        : []),

      {
        path: "/integrations/pms",
        element: shouldShowLegacyPmsUi() ? (
          <PmsConnectionsPage />
        ) : (
          <Navigate to="/overview" replace />
        ),
      },
      { path: "/integrations/ttlock", element: <TtlockConnectPage /> },
      { path: "/integrations/tuya-premium", element: <TuyaIntegrationPremiumPage /> },
      { path: "/integrations/tuya", element: <TuyaIntegrationPage /> },
      {
        path: "/integrations/pms/listings-mapping",
        element: shouldShowLegacyPmsUi() ? (
          <ListingsMappingPage />
        ) : (
          <Navigate to="/overview" replace />
        ),
      },
    ],
  },

{
  path: "/admin/sales-followups",
  element: (
    <RequireHost>
      <PlatformAdminRoute>
        <AdminSalesFollowupsPage />
      </PlatformAdminRoute>
    </RequireHost>
  ),
},

 {
  path: "/admin/demo-center",
  element: (
    <RequireHost>
      <PlatformAdminRoute>
        <AdminDemoCenterPage />
      </PlatformAdminRoute>
    </RequireHost>
  ),
},

{
    path: "/admin/financial",
    element: (
      <RequireHost>
        <PlatformAdminRoute>
          <AdminFinancialPage />
        </PlatformAdminRoute>
      </RequireHost>
    ),
  },
]);
