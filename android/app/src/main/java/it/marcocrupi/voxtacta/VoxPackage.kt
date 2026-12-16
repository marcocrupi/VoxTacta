package it.marcocrupi.voxtacta

import com.facebook.fbreact.specs.NativeVoxSpeechSpec
import com.facebook.fbreact.specs.NativeVoxStorageSpec
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

internal class VoxPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    when (name) {
      NativeVoxSpeechSpec.NAME -> VoxSpeech(reactContext)
      NativeVoxStorageSpec.NAME -> VoxStorage(reactContext)
      else -> null
    }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      NativeVoxSpeechSpec.NAME to VoxSpeech::class.java,
      NativeVoxStorageSpec.NAME to VoxStorage::class.java,
    ).mapValues { (name, type) ->
      ReactModuleInfo(name, type.name, false, false, false, true)
    }
  }
}
