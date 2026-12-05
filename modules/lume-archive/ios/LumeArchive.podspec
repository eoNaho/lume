Pod::Spec.new do |s|
  s.name           = 'LumeArchive'
  s.version        = '0.1.0'
  s.summary        = 'Descompacta CBR (RAR) e CB7 (7z) no aparelho'
  s.description    = 'Módulo nativo do Lume para abrir quadrinhos em RAR e 7z'
  s.author         = 'Lume'
  s.homepage       = 'https://github.com/eoNaho/lume'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'SWCompression', '~> 4.8'
  s.dependency 'UnrarKit', '~> 2.11'
  s.source_files = '**/*.{h,m,mm,swift}'
end
