ALTER TABLE users ADD COLUMN country TEXT CHECK (country IS NULL OR country IN ('IN', 'US'));
ALTER TABLE users ADD COLUMN city TEXT;
ALTER TABLE host_profiles ADD COLUMN country TEXT CHECK (country IS NULL OR country IN ('IN', 'US'));
ALTER TABLE host_profiles ADD COLUMN state TEXT;
