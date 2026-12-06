Pod::Spec.new do |s|
  s.name           = 'DeviceIntegrity'
  s.version        = '1.0.0'
  s.summary        = 'Integrity checks on the device for ProtestBase'
  s.description    = 'Checks for an attached debugger, hooking frameworks and a jailbreak, on the device only'
  s.author         = 'ProtestBase'
  s.homepage       = 'https://protestbase.be'
  s.license        = 'UNLICENSED'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
