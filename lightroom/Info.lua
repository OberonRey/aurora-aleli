-- Aurora Aleli para Lightroom Classic.
return {
	LrSdkVersion = 10.0,
	LrSdkMinimumVersion = 6.0,
	LrToolkitIdentifier = 'app.auroraaleli.lightroom',
	LrPluginName = 'Aurora Aleli',
	LrPluginInfoUrl = 'https://github.com/OberonRey/aurora-aleli',
	LrLibraryMenuItems = {
		{ title = 'Revelar los originales en Aurora Aleli', file = 'Revelar.lua', enabledWhen = 'photosSelected' },
		{ title = 'Traer las fotos terminadas', file = 'Traer.lua' },
	},
	LrExportMenuItems = {
		{ title = 'Revelar los originales en Aurora Aleli', file = 'Revelar.lua', enabledWhen = 'photosSelected' },
	},
	VERSION = { major = 0, minor = 0, revision = 0, display = '@VERSION@' },
}
