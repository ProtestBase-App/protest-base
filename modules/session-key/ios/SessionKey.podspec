Pod::Spec.new do |s|
  s.name           = 'SessionKey'
  s.version        = '1.0.0'
  s.summary        = 'A signing key on the phone for ProtestBase sessions'
  s.description    = 'Keeps a P-256 key in the Secure Enclave and signs proofs that tie a session to this phone'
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
