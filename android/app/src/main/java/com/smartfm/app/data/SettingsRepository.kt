package com.smartfm.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.smartfm.app.model.DuplicateStrategy
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.smartFmDataStore: DataStore<Preferences> by preferencesDataStore(name = "smartfm_settings")

class SettingsRepository(private val context: Context) {

    private object Keys {
        val DUPLICATE_STRATEGY = stringPreferencesKey("duplicate_detection_strategy")
        val SAF_ROOT_URI = stringPreferencesKey("saf_root_uri")
    }

    val duplicateStrategyFlow: Flow<DuplicateStrategy> = context.smartFmDataStore.data.map { prefs ->
        val raw = prefs[Keys.DUPLICATE_STRATEGY]
        DuplicateStrategy.entries.firstOrNull { it.name == raw }
            ?: DuplicateStrategy.PARTIAL_THEN_FULL_SHA256
    }

    val safRootUriFlow: Flow<String?> = context.smartFmDataStore.data.map { prefs ->
        prefs[Keys.SAF_ROOT_URI]
    }

    suspend fun setDuplicateStrategy(strategy: DuplicateStrategy) {
        context.smartFmDataStore.edit { prefs ->
            prefs[Keys.DUPLICATE_STRATEGY] = strategy.name
        }
    }

    suspend fun setSafRootUri(uri: String) {
        context.smartFmDataStore.edit { prefs ->
            prefs[Keys.SAF_ROOT_URI] = uri
        }
    }
}
