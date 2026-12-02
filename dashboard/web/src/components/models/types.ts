import type { Dispatch, SetStateAction } from 'react';

export type Role = 'primary' | 'advisor';
export type Field = 'provider' | 'model' | 'variant';
export type SettingField = Field | 'enabled';
export type SettingValue = string | boolean | undefined;
export type Source = 'project' | 'global' | 'unset';
export type RoleSettings = { provider?: string; model?: string; variant?: string; enabled?: boolean };
export type ModelsSettings = Partial<Record<Role, RoleSettings>>;
export type Project = Record<Role, RoleSettings>;
export type CatalogEntry = { provider: { id: string; name?: string }; model: { id: string; name?: string } };
export type CatalogState = { status: 'loading' | 'ready' | 'empty' | 'error'; models: CatalogEntry[]; error?: string | null };
export type VariantState = { provider?: string; model?: string; status: 'idle' | 'loading' | 'ready' | 'error'; values: string[]; error?: string };
export type VariantMap = Partial<Record<Role, VariantState>>;
export type SettingsBody = { global?: ModelsSettings; effective?: ModelsSettings; project?: ModelsSettings };
export type ChangeHandler = (role: Role, field: SettingField, value: SettingValue) => void;
export type Setter<T> = Dispatch<SetStateAction<T>>;

