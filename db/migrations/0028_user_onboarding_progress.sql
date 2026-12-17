-- Migration 0028: Table de progression de l'onboarding interactif
-- Suit la progression de chaque utilisateur sur chaque parcours d'onboarding
-- (public, client, vendeur, administrateur). Aucune donnée existante n'est modifiée.

CREATE TABLE IF NOT EXISTS user_onboarding_progress (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    path TEXT NOT NULL, -- 'public' | 'client' | 'vendor' | 'admin'
    current_step INTEGER NOT NULL DEFAULT 0,
    completed_steps JSONB NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'in_progress', -- 'in_progress' | 'completed' | 'dismissed'
    last_step_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_onboarding_progress_user_id_idx ON user_onboarding_progress(user_id);
CREATE INDEX IF NOT EXISTS user_onboarding_progress_path_idx ON user_onboarding_progress(path);
CREATE UNIQUE INDEX IF NOT EXISTS user_onboarding_progress_user_path_unique_idx ON user_onboarding_progress(user_id, path);
