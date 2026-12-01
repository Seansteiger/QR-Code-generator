$ErrorActionPreference = 'Stop'
node "$PSScriptRoot\cli.cjs" @args
exit $LASTEXITCODE
