import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import GuestOnly from "./components/GuestOnly";
import Layout from "./components/Layout";
import RequireAuth from "./components/RequireAuth";
import { ToastProvider } from "./components/Toast";
import { isNativeApp } from "./lib/nativeWidgets";
import AppendPage from "./pages/AppendPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import HistoryPage from "./pages/HistoryPage";
import HomePage from "./pages/HomePage";
import IngredientPage from "./pages/IngredientPage";
import ManagePage from "./pages/ManagePage";
import MealPage from "./pages/MealPage";
import OneTimeMealPage from "./pages/OneTimeMealPage";
import RecipePage from "./pages/RecipePage";
import RecipesPage from "./pages/RecipesPage";
import RecipeViewPage from "./pages/RecipeViewPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import SettingsPage from "./pages/SettingsPage";
import SignInPage from "./pages/SignInPage";
import SignUpPage from "./pages/SignUpPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import WidgetsPage from "./pages/WidgetsPage";

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/sign-in" element={<SignInPage />} />
            <Route path="/sign-up" element={<SignUpPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/home" replace />} />
              <Route path="/home" element={<HomePage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/recipes" element={<RecipesPage />} />
              <Route path="/manage" element={<ManagePage />} />
              <Route
                path="/widgets"
                element={isNativeApp() ? <WidgetsPage /> : <Navigate to="/home" replace />}
              />
            </Route>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/manage/ingredient" element={<IngredientPage />} />
            <Route path="/manage/ingredient/:id" element={<IngredientPage />} />
            <Route path="/manage/meal" element={<MealPage />} />
            <Route path="/manage/meal/:id" element={<MealPage />} />
            <Route path="/recipes/new" element={<RecipePage />} />
            <Route path="/recipes/:id/edit" element={<RecipePage />} />
            <Route path="/recipes/:id" element={<RecipeViewPage />} />
            <Route path="/append" element={<AppendPage />} />
            <Route path="/append/onetime" element={<OneTimeMealPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}
