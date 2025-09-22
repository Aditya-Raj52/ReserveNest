// Authentication Module for Reserve Nest
// Campus Resource Booking System

class AuthManager {
    constructor() {
        this.currentUser = null;
        this.authState = 'loading'; // loading, authenticated, unauthenticated
        this.initializeAuth();
        this.bindEvents();
    }

    // ===== INITIALIZATION =====
    async initializeAuth() {
        try {
            // Check if services are available
            if (!window.ReserveNestServices) {
                console.error('Supabase services not loaded');
                this.showError('System initialization failed. Please refresh the page.');
                return;
            }

            const { AuthService } = window.ReserveNestServices;
            
            // Get current session
            const { data: session, error } = await AuthService.getSession();
            
            if (error) {
                console.error('Session check error:', error);
                this.setAuthState('unauthenticated');
                return;
            }

            if (session?.user) {
                await this.handleSuccessfulAuth(session.user);
            } else {
                this.setAuthState('unauthenticated');
            }

            // Listen for auth changes
            window.ReserveNestServices.supabase.auth.onAuthStateChange((event, session) => {
                console.log('Auth state changed:', event, session);
                this.handleAuthStateChange(event, session);
            });

        } catch (error) {
            console.error('Auth initialization error:', error);
            this.setAuthState('unauthenticated');
        }
    }

    // ===== EVENT BINDING =====
    bindEvents() {
        // Login form
        const loginForm = document.querySelector('#login-form .form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        // Register form
        const registerForm = document.querySelector('#register-form .form');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        }

        // Password toggles
        document.querySelectorAll('.password-toggle').forEach(toggle => {
            toggle.addEventListener('click', (e) => this.togglePassword(e));
        });

        // Real-time validation
        document.querySelectorAll('input[type="email"]').forEach(input => {
            input.addEventListener('blur', () => this.validateEmail(input));
        });

        document.querySelectorAll('input[type="password"]').forEach(input => {
            input.addEventListener('input', () => this.validatePassword(input));
        });

        // Confirm password validation
        const confirmPasswordInput = document.getElementById('confirm-password');
        if (confirmPasswordInput) {
            confirmPasswordInput.addEventListener('input', () => this.validatePasswordMatch());
        }
    }

    // ===== AUTH STATE MANAGEMENT =====
    setAuthState(state) {
        this.authState = state;
        this.updateUI();
    }

    updateUI() {
        const loadingScreen = document.getElementById('loading-screen');
        const authScreen = document.getElementById('auth-screen');
        const mainApp = document.getElementById('main-app');

        switch (this.authState) {
            case 'loading':
                this.showElement(loadingScreen);
                this.hideElement(authScreen);
                this.hideElement(mainApp);
                break;
            case 'unauthenticated':
                this.hideElement(loadingScreen);
                this.showElement(authScreen);
                this.hideElement(mainApp);
                break;
            case 'authenticated':
                this.hideElement(loadingScreen);
                this.hideElement(authScreen);
                this.showElement(mainApp);
                break;
        }
    }

    showElement(element) {
        if (element) element.classList.remove('hidden');
    }

    hideElement(element) {
        if (element) element.classList.add('hidden');
    }

    // ===== AUTHENTICATION HANDLERS =====
    async handleLogin(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const email = formData.get('email').trim();
        const password = formData.get('password');
        const remember = formData.get('remember');

        // Clear previous messages
        this.clearMessages();

        // Validate inputs
        if (!this.validateLoginForm(email, password)) {
            return;
        }

        // Show loading state
        const loginBtn = document.getElementById('login-btn');
        this.setButtonLoading(loginBtn, true);

        try {
            const { AuthService } = window.ReserveNestServices;
            const { data, error } = await AuthService.signIn(email, password);

            if (error) {
                throw new Error(error);
            }

            if (data?.user) {
                await this.handleSuccessfulAuth(data.user);
                this.showSuccess('Welcome back! Redirecting to your dashboard...');
            }

        } catch (error) {
            console.error('Login error:', error);
            this.showError(this.getAuthErrorMessage(error.message));
        } finally {
            this.setButtonLoading(loginBtn, false);
        }
    }

    async handleRegister(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const userData = {
            firstName: formData.get('firstName').trim(),
            lastName: formData.get('lastName').trim(),
            email: formData.get('email').trim(),
            studentId: formData.get('studentId').trim(),
            role: formData.get('role'),
            password: formData.get('password'),
            confirmPassword: formData.get('confirmPassword'),
            terms: formData.get('terms')
        };

        // Clear previous messages
        this.clearMessages();

        // Validate inputs
        if (!this.validateRegisterForm(userData)) {
            return;
        }

        // Show loading state
        const registerBtn = document.getElementById('register-btn');
        this.setButtonLoading(registerBtn, true);

        try {
            const { AuthService } = window.ReserveNestServices;
            const { data, error } = await AuthService.signUp(
                userData.email, 
                userData.password, 
                userData
            );

            if (error) {
                throw new Error(error);
            }

            if (data?.user) {
                this.showSuccess('Account created successfully! Please check your email to verify your account.');
                // Switch to login form after successful registration
                setTimeout(() => {
                    this.switchToLogin();
                }, 2000);
            }

        } catch (error) {
            console.error('Registration error:', error);
            this.showError(this.getAuthErrorMessage(error.message));
        } finally {
            this.setButtonLoading(registerBtn, false);
        }
    }

    async handleSuccessfulAuth(user) {
        try {
            // Get user profile
            const { AuthService } = window.ReserveNestServices;
            const { data: profile, error } = await AuthService.getUserProfile(user.id);

            if (error) {
                console.warn('Could not load user profile:', error);
                // Still proceed with basic user data
                this.currentUser = {
                    id: user.id,
                    email: user.email,
                    firstName: user.user_metadata?.first_name || 'User',
                    lastName: user.user_metadata?.last_name || '',
                    role: user.user_metadata?.role || 'student'
                };
            } else {
                this.currentUser = profile;
            }

            // Update UI with user info
            this.updateUserInfo();
            this.setAuthState('authenticated');

            // Initialize app after successful auth
            if (window.ReserveNestApp) {
                window.ReserveNestApp.initialize(this.currentUser);
            }

        } catch (error) {
            console.error('Auth success handler error:', error);
            this.setAuthState('unauthenticated');
        }
    }

    handleAuthStateChange(event, session) {
        switch (event) {
            case 'SIGNED_IN':
                if (session?.user) {
                    this.handleSuccessfulAuth(session.user);
                }
                break;
            case 'SIGNED_OUT':
                this.currentUser = null;
                this.setAuthState('unauthenticated');
                if (window.ReserveNestApp) {
                    window.ReserveNestApp.cleanup();
                }
                break;
            case 'TOKEN_REFRESHED':
                console.log('Token refreshed');
                break;
        }
    }

    // ===== VALIDATION =====
    validateLoginForm(email, password) {
        let isValid = true;

        // Email validation
        if (!email) {
            this.showFieldError('login-email', 'Email is required');
            isValid = false;
        } else if (!this.isValidEmail(email)) {
            this.showFieldError('login-email', 'Please enter a valid email address');
            isValid = false;
        } else {
            this.clearFieldError('login-email');
        }

        // Password validation
        if (!password) {
            this.showFieldError('login-password', 'Password is required');
            isValid = false;
        } else if (password.length < 6) {
            this.showFieldError('login-password', 'Password must be at least 6 characters');
            isValid = false;
        } else {
            this.clearFieldError('login-password');
        }

        return isValid;
    }

    validateRegisterForm(userData) {
        let isValid = true;

        // First name validation
        if (!userData.firstName) {
            this.showFieldError('first-name', 'First name is required');
            isValid = false;
        } else if (userData.firstName.length < 2) {
            this.showFieldError('first-name', 'First name must be at least 2 characters');
            isValid = false;
        } else {
            this.clearFieldError('first-name');
        }

        // Last name validation
        if (!userData.lastName) {
            this.showFieldError('last-name', 'Last name is required');
            isValid = false;
        } else if (userData.lastName.length < 2) {
            this.showFieldError('last-name', 'Last name must be at least 2 characters');
            isValid = false;
        } else {
            this.clearFieldError('last-name');
        }

        // Email validation
        if (!userData.email) {
            this.showFieldError('register-email', 'Email is required');
            isValid = false;
        } else if (!this.isValidEmail(userData.email)) {
            this.showFieldError('register-email', 'Please enter a valid email address');
            isValid = false;
        } else {
            this.clearFieldError('register-email');
        }

        // Student ID validation
        if (!userData.studentId) {
            this.showFieldError('student-id', 'Student/Staff ID is required');
            isValid = false;
        } else if (userData.studentId.length < 3) {
            this.showFieldError('student-id', 'ID must be at least 3 characters');
            isValid = false;
        } else {
            this.clearFieldError('student-id');
        }

        // Role validation
        if (!userData.role) {
            this.showFieldError('role', 'Please select your role');
            isValid = false;
        } else {
            this.clearFieldError('role');
        }

        // Password validation
        if (!userData.password) {
            this.showFieldError('register-password', 'Password is required');
            isValid = false;
        } else if (userData.password.length < 6) {
            this.showFieldError('register-password', 'Password must be at least 6 characters');
            isValid = false;
        } else if (!this.isStrongPassword(userData.password)) {
            this.showFieldError('register-password', 'Password must contain at least one letter and one number');
            isValid = false;
        } else {
            this.clearFieldError('register-password');
        }

        // Confirm password validation
        if (!userData.confirmPassword) {
            this.showFieldError('confirm-password', 'Please confirm your password');
            isValid = false;
        } else if (userData.password !== userData.confirmPassword) {
            this.showFieldError('confirm-password', 'Passwords do not match');
            isValid = false;
        } else {
            this.clearFieldError('confirm-password');
        }

        // Terms validation
        if (!userData.terms) {
            this.showError('You must agree to the Terms of Service and Privacy Policy');
            isValid = false;
        }

        return isValid;
    }

    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    isStrongPassword(password) {
        // At least one letter and one number
        const hasLetter = /[a-zA-Z]/.test(password);
        const hasNumber = /[0-9]/.test(password);
        return hasLetter && hasNumber;
    }

    validateEmail(input) {
        const email = input.value.trim();
        if (email && !this.isValidEmail(email)) {
            this.showFieldError(input.id, 'Please enter a valid email address');
        } else {
            this.clearFieldError(input.id);
        }
    }

    validatePassword(input) {
        const password = input.value;
        if (password && password.length > 0 && password.length < 6) {
            this.showFieldError(input.id, 'Password must be at least 6 characters');
        } else if (password && input.id === 'register-password' && !this.isStrongPassword(password)) {
            this.showFieldError(input.id, 'Password should contain letters and numbers');
        } else {
            this.clearFieldError(input.id);
        }
    }

    validatePasswordMatch() {
        const password = document.getElementById('register-password')?.value;
        const confirmPassword = document.getElementById('confirm-password')?.value;
        
        if (confirmPassword && password !== confirmPassword) {
            this.showFieldError('confirm-password', 'Passwords do not match');
        } else {
            this.clearFieldError('confirm-password');
        }
    }

    // ===== UI HELPERS =====
    showFieldError(fieldId, message) {
        const field = document.getElementById(fieldId);
        if (!field) return;

        const inputGroup = field.closest('.input-group');
        if (!inputGroup) return;

        // Remove existing error message
        const existingError = inputGroup.querySelector('.validation-message.error');
        if (existingError) {
            existingError.remove();
        }

        // Add error styling
        field.classList.add('error');

        // Add error message
        const errorDiv = document.createElement('div');
        errorDiv.className = 'validation-message error';
        errorDiv.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${message}`;
        inputGroup.appendChild(errorDiv);
    }

    clearFieldError(fieldId) {
        const field = document.getElementById(fieldId);
        if (!field) return;

        const inputGroup = field.closest('.input-group');
        if (!inputGroup) return;

        // Remove error styling
        field.classList.remove('error');

        // Remove error message
        const existingError = inputGroup.querySelector('.validation-message.error');
        if (existingError) {
            existingError.remove();
        }
    }

    showError(message) {
        this.showMessage(message, 'error');
    }

    showSuccess(message) {
        this.showMessage(message, 'success');
    }

    showMessage(message, type = 'info') {
        // Remove existing messages
        this.clearMessages();

        // Create message element
        const messageDiv = document.createElement('div');
        messageDiv.className = `form-message ${type}`;
        
        const icon = type === 'error' ? 'fas fa-exclamation-circle' : 
                    type === 'success' ? 'fas fa-check-circle' : 
                    'fas fa-info-circle';
        
        messageDiv.innerHTML = `<i class="${icon}"></i> ${message}`;

        // Insert before the first form
        const authContainer = document.querySelector('.auth-container');
        const firstForm = authContainer.querySelector('.auth-form:not(.hidden)');
        if (firstForm) {
            firstForm.insertBefore(messageDiv, firstForm.querySelector('.form'));
        }

        // Auto-remove success messages
        if (type === 'success') {
            setTimeout(() => {
                if (messageDiv.parentNode) {
                    messageDiv.remove();
                }
            }, 5000);
        }
    }

    clearMessages() {
        document.querySelectorAll('.form-message').forEach(msg => msg.remove());
    }

    setButtonLoading(button, loading) {
        if (!button) return;

        if (loading) {
            button.classList.add('btn-loading');
            button.disabled = true;
        } else {
            button.classList.remove('btn-loading');
            button.disabled = false;
        }
    }

    updateUserInfo() {
        if (!this.currentUser) return;

        const userNameEl = document.getElementById('user-name');
        const userRoleEl = document.getElementById('user-role');

        if (userNameEl) {
            userNameEl.textContent = `${this.currentUser.first_name || this.currentUser.firstName} ${this.currentUser.last_name || this.currentUser.lastName}`;
        }

        if (userRoleEl) {
            userRoleEl.textContent = (this.currentUser.role || '').charAt(0).toUpperCase() + (this.currentUser.role || '').slice(1);
        }
    }

    getAuthErrorMessage(errorMessage) {
        // Map Supabase errors to user-friendly messages
        const errorMap = {
            'Invalid login credentials': 'Invalid email or password. Please try again.',
            'Email not confirmed': 'Please check your email and click the confirmation link before signing in.',
            'User already registered': 'An account with this email already exists. Please sign in instead.',
            'Signup not allowed for this instance': 'Account registration is currently disabled. Please contact support.',
            'Password should be at least 6 characters': 'Password must be at least 6 characters long.'
        };

        return errorMap[errorMessage] || errorMessage || 'An unexpected error occurred. Please try again.';
    }

    // ===== PUBLIC METHODS =====
    togglePassword(event) {
        const toggle = event.target;
        const targetId = toggle.onclick.toString().match(/togglePassword\('(.+?)'\)/)?.[1];
        const passwordField = document.getElementById(targetId);

        if (!passwordField) return;

        if (passwordField.type === 'password') {
            passwordField.type = 'text';
            toggle.classList.remove('fa-eye');
            toggle.classList.add('fa-eye-slash');
        } else {
            passwordField.type = 'password';
            toggle.classList.remove('fa-eye-slash');
            toggle.classList.add('fa-eye');
        }
    }

    switchToRegister() {
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        
        if (loginForm && registerForm) {
            loginForm.classList.add('hidden');
            registerForm.classList.remove('hidden');
            this.clearMessages();
        }
    }

    switchToLogin() {
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        
        if (loginForm && registerForm) {
            registerForm.classList.add('hidden');
            loginForm.classList.remove('hidden');
            this.clearMessages();
        }
    }

    async logout() {
        try {
            const { AuthService } = window.ReserveNestServices;
            const { error } = await AuthService.signOut();
            
            if (error) {
                throw new Error(error);
            }

            // Clear current user and state
            this.currentUser = null;
            this.setAuthState('unauthenticated');
            
            // Clear any app data
            if (window.ReserveNestApp) {
                window.ReserveNestApp.cleanup();
            }

        } catch (error) {
            console.error('Logout error:', error);
            this.showError('Error signing out. Please try again.');
        }
    }

    getCurrentUser() {
        return this.currentUser;
    }

    isAuthenticated() {
        return this.authState === 'authenticated' && this.currentUser !== null;
    }
}

// ===== GLOBAL FUNCTIONS (for HTML onclick handlers) =====
function togglePassword(fieldId) {
    if (window.ReserveNestAuth) {
        const event = { target: { onclick: () => `togglePassword('${fieldId}')` } };
        window.ReserveNestAuth.togglePassword(event);
    }
}

function switchToRegister() {
    if (window.ReserveNestAuth) {
        window.ReserveNestAuth.switchToRegister();
    }
}

function switchToLogin() {
    if (window.ReserveNestAuth) {
        window.ReserveNestAuth.switchToLogin();
    }
}

function logout() {
    if (window.ReserveNestAuth) {
        window.ReserveNestAuth.logout();
    }
}

// ===== INITIALIZE AUTH MANAGER =====
document.addEventListener('DOMContentLoaded', () => {
    window.ReserveNestAuth = new AuthManager();
});

// Export for module use
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AuthManager;
}