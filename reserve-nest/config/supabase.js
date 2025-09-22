// Supabase Configuration for Reserve Nest
// Campus Resource Booking System


const SUPABASE_CONFIG = {
    
    url: 'https://lrdapeniydnnuderficf.supabase.co', // e.g., 'https://xyzcompany.supabase.co'
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxyZGFwZW5peWRubnVkZXJmaWNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg1NDc5NjcsImV4cCI6MjA3NDEyMzk2N30.Q4NRMyTULk-9WubmtQMX8hr2qM4IcNlaqPa9mvl57uw', // Your public anon key
    
    // Database configuration
    database: {
        schema: 'public',
        enableRealtime: true,
        realtimeChannels: ['bookings', 'resources', 'notifications']
    },
    
    // Authentication configuration
    auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'implicit'
    },
    
    // Storage configuration (for file uploads like resource images)
    storage: {
        bucketName: 'reserve-nest-assets',
        publicUrl: true
    }
};

// ===== INITIALIZE SUPABASE CLIENT =====
const supabase = window.supabase.createClient(
    SUPABASE_CONFIG.url,
    SUPABASE_CONFIG.anonKey,
    {
        auth: SUPABASE_CONFIG.auth,
        realtime: {
            params: {
                eventsPerSecond: 10
            }
        }
    }
);

// ===== DATABASE SCHEMA CONSTANTS =====
const DB_TABLES = {
    USERS: 'users',
    RESOURCES: 'resources',
    BOOKINGS: 'bookings',
    NOTIFICATIONS: 'notifications',
    CATEGORIES: 'categories',
    REVIEWS: 'reviews',
    AUDIT_LOGS: 'audit_logs'
};

const USER_ROLES = {
    STUDENT: 'student',
    FACULTY: 'faculty',
    STAFF: 'staff',
    ADMIN: 'admin'
};

const BOOKING_STATUS = {
    PENDING: 'pending',
    CONFIRMED: 'confirmed',
    CANCELLED: 'cancelled',
    COMPLETED: 'completed',
    NO_SHOW: 'no_show'
};

const RESOURCE_STATUS = {
    AVAILABLE: 'available',
    OCCUPIED: 'occupied',
    MAINTENANCE: 'maintenance',
    UNAVAILABLE: 'unavailable'
};

const NOTIFICATION_TYPES = {
    BOOKING_CONFIRMATION: 'booking_confirmation',
    BOOKING_REMINDER: 'booking_reminder',
    BOOKING_CANCELLATION: 'booking_cancellation',
    RESOURCE_UPDATE: 'resource_update',
    SYSTEM_ALERT: 'system_alert'
};

// ===== AUTHENTICATION HELPERS =====
const AuthService = {
    // Sign up new user
    async signUp(email, password, userData) {
        try {
            const { data: authData, error: authError } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        first_name: userData.firstName,
                        last_name: userData.lastName,
                        student_id: userData.studentId,
                        role: userData.role
                    }
                }
            });

            if (authError) throw authError;

            // Insert additional user data into profiles table
            if (authData.user) {
                const { error: profileError } = await supabase
                    .from(DB_TABLES.USERS)
                    .insert([{
                        id: authData.user.id,
                        email: authData.user.email,
                        first_name: userData.firstName,
                        last_name: userData.lastName,
                        student_id: userData.studentId,
                        role: userData.role,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    }]);

                if (profileError) throw profileError;
            }

            return { data: authData, error: null };
        } catch (error) {
            console.error('Sign up error:', error);
            return { data: null, error: error.message };
        }
    },

    // Sign in user
    async signIn(email, password) {
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw error;
            return { data, error: null };
        } catch (error) {
            console.error('Sign in error:', error);
            return { data: null, error: error.message };
        }
    },

    // Sign out user
    async signOut() {
        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            return { error: null };
        } catch (error) {
            console.error('Sign out error:', error);
            return { error: error.message };
        }
    },

    // Get current session
    async getSession() {
        try {
            const { data: { session }, error } = await supabase.auth.getSession();
            if (error) throw error;
            return { data: session, error: null };
        } catch (error) {
            console.error('Get session error:', error);
            return { data: null, error: error.message };
        }
    },

    // Get current user profile
    async getUserProfile(userId) {
        try {
            const { data, error } = await supabase
                .from(DB_TABLES.USERS)
                .select('*')
                .eq('id', userId)
                .single();

            if (error) throw error;
            return { data, error: null };
        } catch (error) {
            console.error('Get user profile error:', error);
            return { data: null, error: error.message };
        }
    },

    // Update user profile
    async updateProfile(userId, updates) {
        try {
            const { data, error } = await supabase
                .from(DB_TABLES.USERS)
                .update({ ...updates, updated_at: new Date().toISOString() })
                .eq('id', userId)
                .select()
                .single();

            if (error) throw error;
            return { data, error: null };
        } catch (error) {
            console.error('Update profile error:', error);
            return { data: null, error: error.message };
        }
    },

    // Reset password
    async resetPassword(email) {
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`
            });

            if (error) throw error;
            return { error: null };
        } catch (error) {
            console.error('Reset password error:', error);
            return { error: error.message };
        }
    }
};

// ===== DATABASE HELPERS =====
const DatabaseService = {
    // Generic fetch with error handling
    async fetch(table, query = {}) {
        try {
            let queryBuilder = supabase.from(table).select(query.select || '*');
            
            if (query.filter) {
                Object.entries(query.filter).forEach(([key, value]) => {
                    queryBuilder = queryBuilder.eq(key, value);
                });
            }
            
            if (query.order) {
                queryBuilder = queryBuilder.order(query.order.column, { 
                    ascending: query.order.ascending !== false 
                });
            }
            
            if (query.limit) {
                queryBuilder = queryBuilder.limit(query.limit);
            }

            const { data, error } = await queryBuilder;
            if (error) throw error;
            
            return { data, error: null };
        } catch (error) {
            console.error(`Fetch ${table} error:`, error);
            return { data: null, error: error.message };
        }
    },

    // Generic insert
    async insert(table, data) {
        try {
            const { data: result, error } = await supabase
                .from(table)
                .insert(data)
                .select()
                .single();

            if (error) throw error;
            return { data: result, error: null };
        } catch (error) {
            console.error(`Insert ${table} error:`, error);
            return { data: null, error: error.message };
        }
    },

    // Generic update
    async update(table, id, data) {
        try {
            const { data: result, error } = await supabase
                .from(table)
                .update({ ...data, updated_at: new Date().toISOString() })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;
            return { data: result, error: null };
        } catch (error) {
            console.error(`Update ${table} error:`, error);
            return { data: null, error: error.message };
        }
    },

    // Generic delete
    async delete(table, id) {
        try {
            const { error } = await supabase
                .from(table)
                .delete()
                .eq('id', id);

            if (error) throw error;
            return { error: null };
        } catch (error) {
            console.error(`Delete ${table} error:`, error);
            return { error: error.message };
        }
    }
};

// ===== REALTIME SUBSCRIPTIONS =====
const RealtimeService = {
    subscriptions: new Map(),

    // Subscribe to table changes
    subscribe(table, callback, filter = {}) {
        const subscriptionKey = `${table}_${JSON.stringify(filter)}`;
        
        if (this.subscriptions.has(subscriptionKey)) {
            return this.subscriptions.get(subscriptionKey);
        }

        let subscription = supabase
            .channel(`${table}_changes`)
            .on('postgres_changes', 
                { 
                    event: '*', 
                    schema: 'public', 
                    table: table,
                    ...filter
                }, 
                callback
            )
            .subscribe();

        this.subscriptions.set(subscriptionKey, subscription);
        return subscription;
    },

    // Unsubscribe from changes
    unsubscribe(subscriptionKey) {
        if (this.subscriptions.has(subscriptionKey)) {
            const subscription = this.subscriptions.get(subscriptionKey);
            supabase.removeChannel(subscription);
            this.subscriptions.delete(subscriptionKey);
        }
    },

    // Unsubscribe from all
    unsubscribeAll() {
        this.subscriptions.forEach((subscription) => {
            supabase.removeChannel(subscription);
        });
        this.subscriptions.clear();
    }
};

// ===== STORAGE HELPERS =====
const StorageService = {
    // Upload file
    async uploadFile(bucket, path, file) {
        try {
            const { data, error } = await supabase.storage
                .from(bucket)
                .upload(path, file, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (error) throw error;
            return { data, error: null };
        } catch (error) {
            console.error('Upload file error:', error);
            return { data: null, error: error.message };
        }
    },

    // Get public URL
    getPublicUrl(bucket, path) {
        const { data } = supabase.storage
            .from(bucket)
            .getPublicUrl(path);
        
        return data.publicUrl;
    },

    // Delete file
    async deleteFile(bucket, path) {
        try {
            const { error } = await supabase.storage
                .from(bucket)
                .remove([path]);

            if (error) throw error;
            return { error: null };
        } catch (error) {
            console.error('Delete file error:', error);
            return { error: error.message };
        }
    }
};

// ===== EXPORT SERVICES =====
window.ReserveNestServices = {
    supabase,
    AuthService,
    DatabaseService,
    RealtimeService,
    StorageService,
    constants: {
        DB_TABLES,
        USER_ROLES,
        BOOKING_STATUS,
        RESOURCE_STATUS,
        NOTIFICATION_TYPES
    }
};

// ===== SETUP INSTRUCTIONS (Comment out in production) =====
console.log(`
🏛️ Reserve Nest - Campus Resource Booking System
📋 Supabase Setup Instructions:

1. Create a new Supabase project at https://supabase.com
2. Replace the URL and ANON_KEY in this file with your project credentials
3. Run the following SQL commands in your Supabase SQL editor:

-- Enable Row Level Security
ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY;

-- Create custom tables
CREATE TABLE users (
    id UUID REFERENCES auth.users(id) PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    student_id TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'staff', 'admin')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE categories (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    icon TEXT,
    color TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE resources (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    category_id UUID REFERENCES categories(id),
    location TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 1,
    amenities TEXT[], -- Array of amenities
    images TEXT[], -- Array of image URLs
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'maintenance', 'unavailable')),
    hourly_rate DECIMAL(10,2) DEFAULT 0,
    booking_rules JSONB, -- JSON object for booking rules
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE bookings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES users(id) NOT NULL,
    resource_id UUID REFERENCES resources(id) NOT NULL,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
    purpose TEXT,
    attendees INTEGER DEFAULT 1,
    total_cost DECIMAL(10,2) DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT no_overlap_bookings UNIQUE (resource_id, start_time, end_time)
);

CREATE TABLE notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES users(id) NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    data JSONB, -- Additional data for the notification
    read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE reviews (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES users(id) NOT NULL,
    resource_id UUID REFERENCES resources(id) NOT NULL,
    booking_id UUID REFERENCES bookings(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id UUID,
    details JSONB,
    ip_address INET,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_bookings_user_id ON bookings(user_id);
CREATE INDEX idx_bookings_resource_id ON bookings(resource_id);
CREATE INDEX idx_bookings_start_time ON bookings(start_time);
CREATE INDEX idx_bookings_status ON bookings(status);
CREATE INDEX idx_notifications_user_id ON bookings(user_id);
CREATE INDEX idx_resources_category_id ON resources(category_id);
CREATE INDEX idx_resources_status ON resources(status);

-- Set up Row Level Security policies
-- Users can read their own profile
CREATE POLICY "Users can read own profile" ON users
    FOR SELECT USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users can update own profile" ON users
    FOR UPDATE USING (auth.uid() = id);

-- Everyone can read resources
CREATE POLICY "Everyone can read resources" ON resources
    FOR SELECT TO authenticated USING (true);

-- Users can read their own bookings
CREATE POLICY "Users can read own bookings" ON bookings
    FOR SELECT USING (auth.uid() = user_id);

-- Users can create bookings
CREATE POLICY "Users can create bookings" ON bookings
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own bookings
CREATE POLICY "Users can update own bookings" ON bookings
    FOR UPDATE USING (auth.uid() = user_id);

-- Users can read their own notifications
CREATE POLICY "Users can read own notifications" ON notifications
    FOR SELECT USING (auth.uid() = user_id);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE resources;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;

-- Create storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('reserve-nest-assets', 'reserve-nest-assets', true);

4. Update the configuration variables at the top of this file
5. Test the connection by running: window.ReserveNestServices.supabase.auth.getSession()
`);