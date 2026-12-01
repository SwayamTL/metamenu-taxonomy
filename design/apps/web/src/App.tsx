import { Navigate, Route, Routes } from 'react-router';
import { AppLayout } from './layout/AppLayout';
import { OverviewPage } from './pages/OverviewPage';
import { CompetitorsPage } from './pages/CompetitorsPage';
import { CategoryPage } from './pages/CategoryPage';
import { SubcategoryPage } from './pages/SubcategoryPage';
import { ActionPlanPage } from './pages/ActionPlanPage';
import { AuditPage } from './pages/AuditPage';
import { DesignSystemPage } from './pages/DesignSystemPage';

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="competitors" element={<CompetitorsPage />} />
        <Route path="categories" element={<CategoryPage />} />
        <Route path="categories/:categoryId" element={<CategoryPage />} />
        <Route path="subcategories/:subcategoryId" element={<SubcategoryPage />} />
        <Route path="plan" element={<ActionPlanPage />} />
        <Route path="audit/:pageId" element={<AuditPage />} />
        <Route path="design-system" element={<DesignSystemPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
