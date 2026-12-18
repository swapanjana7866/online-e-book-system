import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { isLibrarianSession } from './services/auth.js';
import { FavouritesProvider } from './context/FavouritesContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import SiteLayout from './layouts/SiteLayout.jsx';
import UserDashboardLayout from './layouts/UserDashboardLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AdminRoute from './components/AdminRoute.jsx';
import HomePage from './pages/HomePage.jsx';
import BooksPage from './pages/BooksPage.jsx';
import BookDetailsPage from './pages/BookDetailsPage.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { FavouritesPage, UserProfilePage } from './pages/UserDashboardPages.jsx';
import { ReadingHistoryPage } from './pages/ReadingHistoryPage.jsx';
const PdfReaderPage = lazy(() => import('./pages/PdfReaderPage.jsx'));
import { AdminAnalyticsPage, LibrarianDashboardPage } from './pages/AdminDashboardPages.jsx';
import { AdminBookFormPage, AdminCategoriesPage } from './pages/AdminManagementPages.jsx';
import AdminUsersPage from './pages/AdminUsersPage.jsx';
import './index.css';

function NotFoundPage() {
  return <div className="page-container detail-error"><span className="eyebrow">PAGE NOT FOUND</span><h1>This page took<br /><em>a wrong turn.</em></h1><p>Let’s find you a better shelf.</p><a className="button button-dark" href="/books">Explore the library</a></div>;
}

function ProfileRoute() {
  const { user } = useAuth();
  return isLibrarianSession(user) ? <Navigate to="/admin" replace /> : <UserProfilePage />;
}

function App() {
  return <ToastProvider><BrowserRouter><AuthProvider><FavouritesProvider><Routes>
    <Route element={<SiteLayout />}>
      <Route index element={<HomePage />} />
      <Route path="books" element={<BooksPage />} />
      <Route path="books/:id" element={<BookDetailsPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="books/:id/read" element={<Suspense fallback={<div className="reader-loading">Loading reader…</div>}><PdfReaderPage /></Suspense>} />
        <Route element={<UserDashboardLayout />}>
          <Route path="dashboard">
            <Route index element={<BooksPage dashboard />} />
            <Route path="books" element={<BooksPage dashboard />} />
            <Route path="profile" element={<ProfileRoute />} />
            <Route path="favourites" element={<FavouritesPage />} />
            <Route path="history" element={<ReadingHistoryPage />} />
          </Route>
          <Route element={<AdminRoute />}>
            <Route path="admin">
              <Route index element={<LibrarianDashboardPage />} />
              <Route path="books" element={<BooksPage dashboard manage />} />
              <Route path="books/new" element={<AdminBookFormPage key="new" />} />
              <Route path="books/:id/edit" element={<AdminBookFormPage key="edit" />} />
              <Route path="books/:id" element={<BookDetailsPage manage />} />
              <Route path="profile" element={<Navigate to="/admin" replace />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Route>
    <Route path="login" element={<LoginPage key="user" />} />
    <Route path="librarian/login" element={<LoginPage key="librarian" librarian />} />
    <Route path="register" element={<RegisterPage />} />
  </Routes></FavouritesProvider></AuthProvider></BrowserRouter></ToastProvider>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);

