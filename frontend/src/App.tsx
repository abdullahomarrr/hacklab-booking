import { BrowserRouter, Route, Routes } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import Layout, { SignedIn } from './components/Layout';
import { ToastProvider } from './components/Toast';
import Admin from './pages/Admin';
import Approvals from './pages/Approvals';
import ApproveLink from './pages/ApproveLink';
import Book from './pages/Book';
import BookingDetails from './pages/BookingDetails';
import Door from './pages/Door';
import Groups from './pages/Groups';
import Home from './pages/Home';
import MyBookings from './pages/MyBookings';
import NotFound from './pages/NotFound';
import RequestSent from './pages/RequestSent';
import Settings from './pages/Settings';

const App = () => (
    <ErrorBoundary>
        <ToastProvider>
            <BrowserRouter>
                <Routes>
                    <Route path="/joan/:roomName" element={<Door />} />
                    <Route element={<SignedIn />}>
                        <Route element={<Layout />}>
                            <Route path="/" element={<Home />} />
                            <Route path="/book" element={<Book />} />
                            <Route path="/book/details" element={<BookingDetails />} />
                            <Route path="/book/sent/:id" element={<RequestSent />} />
                            <Route path="/bookings" element={<MyBookings />} />
                            <Route path="/groups" element={<Groups />} />
                            <Route path="/approvals" element={<Approvals />} />
                            <Route path="/admin" element={<Admin />} />
                            <Route path="/settings" element={<Settings />} />
                            <Route path="*" element={<NotFound />} />
                        </Route>
                        <Route path="/approve/:id" element={<ApproveLink />} />
                        <Route path="/deny/:id" element={<ApproveLink isDeclining />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </ToastProvider>
    </ErrorBoundary>
);

export default App;
