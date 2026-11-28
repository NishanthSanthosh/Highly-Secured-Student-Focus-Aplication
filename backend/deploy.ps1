param(
  [string[]]$Services = @('habits', 'jobs', 'budget', 'coder', 'problems', 'tutor'),
  [string]$SettingsFile = (Join-Path $PSScriptRoot 'deploy.settings.json')
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

if ((Test-Path $SettingsFile) -eq $false) {
  throw "Missing $SettingsFile. Copy deploy.settings.example.json to deploy.settings.json and fill it in."
}
$settings = Get-Content $SettingsFile -Raw | ConvertFrom-Json
foreach ($name in 'region', 'apiId', 'authorizerId', 'runtime', 'allowedOrigin', 'cognitoIssuer', 'cognitoClientId') {
  if ([string]::IsNullOrEmpty($settings.$name)) { throw "$SettingsFile is missing '$name'" }
}
$Region = $settings.region
$ApiId = $settings.apiId
$AuthorizerId = $settings.authorizerId
$Runtime = $settings.runtime
$AllowedOrigin = $settings.allowedOrigin
if ($Services -contains 'tutor' -and [string]::IsNullOrEmpty($settings.bedrockModelId)) {
  throw "$SettingsFile is missing 'bedrockModelId' (needed for the tutor service)"
}

$userActions = @('dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:Query')

$config = @{
  habits = @{
    Table   = 'student-focus-habits'
    HashKey = 'userId'
    SortKey = 'habitId'
    Actions = $userActions
    Routes  = @(
      'GET /habits', 'POST /habits',
      'PATCH /habits/{habitId}', 'DELETE /habits/{habitId}',
      'PATCH /habits/{habitId}/checks/{date}'
    )
  }
  jobs = @{
    Table   = 'student-focus-jobs'
    HashKey = 'userId'
    SortKey = 'jobId'
    Actions = $userActions
    Routes  = @('GET /jobs', 'POST /jobs', 'PATCH /jobs/{jobId}', 'DELETE /jobs/{jobId}')
  }
  budget = @{
    Table   = 'student-focus-budget'
    HashKey = 'userId'
    SortKey = 'itemId'
    Actions = $userActions
    Routes  = @(
      'GET /budget',
      'POST /budget/categories', 'PATCH /budget/categories/{itemId}', 'DELETE /budget/categories/{itemId}',
      'POST /budget/expenses', 'PATCH /budget/expenses/{itemId}', 'DELETE /budget/expenses/{itemId}'
    )
  }
  coder = @{
    Table   = 'student-focus-coder'
    HashKey = 'userId'
    SortKey = 'problemId'
    Actions = $userActions
    Routes  = @('GET /coder', 'PATCH /coder/{problemId}')
  }
  problems = @{
    Table   = 'student-focus-problems'
    HashKey = 'problemId'
    SortKey = $null
    Actions = @('dynamodb:GetItem', 'dynamodb:Scan')
    Routes  = @('GET /problems', 'GET /problems/{problemId}')
  }
  tutor = @{
    Table               = 'student-focus-tutor-chats'
    HashKey             = 'userId'
    SortKey             = 'problemId'
    Actions             = @('dynamodb:GetItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem')
    Routes              = @('GET /tutor/{problemId}', 'POST /tutor/{problemId}', 'DELETE /tutor/{problemId}')
    Timeout             = 25
    TtlAttribute        = 'expiresAt'
    ReservedConcurrency = 20
    ThrottledRoute      = @{ Key = 'POST /tutor/{problemId}'; Rate = 5; Burst = 10 }
  }
}

function Invoke-Aws {
  $output = & aws @args
  if ($LASTEXITCODE -ne 0) { throw "aws $($args -join ' ') failed" }
  $output
}

function Test-Aws {
  $ErrorActionPreference = 'Continue'
  & aws @args *> $null
  $LASTEXITCODE -eq 0
}

function New-LambdaZip($service, $zipPath) {
  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  if (Test-Path $zipPath) { Remove-Item $zipPath }
  $zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
  try {
    $files = @{
      "$service/index.mjs"  = Join-Path $here "$service\index.mjs"
      'shared/common.mjs'   = Join-Path $here 'shared\common.mjs'
    }
    foreach ($name in $files.Keys) {
      [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, $files[$name], $name)
    }
  } finally {
    $zip.Dispose()
  }
}

$account = Invoke-Aws sts get-caller-identity --query Account --output text
$temp = Join-Path $env:TEMP 'student-focus-deploy'
New-Item -ItemType Directory -Force $temp | Out-Null

$trust = Join-Path $temp 'trust.json'
Set-Content -Encoding ascii $trust '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'

foreach ($service in $Services) {
  if ($config.ContainsKey($service) -eq $false) { throw "Unknown service '$service'" }
  $c = $config[$service]
  $function = "student-focus-$service"
  $roleName = "$function-role"
  $functionArn = "arn:aws:lambda:${Region}:${account}:function:$function"
  Write-Host "`n== $service =="

  if (Test-Aws dynamodb describe-table --table-name $c.Table --region $Region) {
    Write-Host "table $($c.Table) exists"
  } else {
    $attributes = @("AttributeName=$($c.HashKey),AttributeType=S")
    $keySchema = @("AttributeName=$($c.HashKey),KeyType=HASH")
    if ($c.SortKey) {
      $attributes += "AttributeName=$($c.SortKey),AttributeType=S"
      $keySchema += "AttributeName=$($c.SortKey),KeyType=RANGE"
    }
    Invoke-Aws dynamodb create-table --table-name $c.Table --region $Region `
      --attribute-definitions $attributes --key-schema $keySchema `
      --billing-mode PAY_PER_REQUEST --query TableDescription.TableArn | Out-Null
    Invoke-Aws dynamodb wait table-exists --table-name $c.Table --region $Region
    Write-Host "created table $($c.Table)"
  }

  $roleIsNew = $false
  if (Test-Aws iam get-role --role-name $roleName) {
    Write-Host "role $roleName exists"
  } else {
    Invoke-Aws iam create-role --role-name $roleName --assume-role-policy-document "file://$($trust -replace '\\','/')" | Out-Null
    $roleIsNew = $true
    Write-Host "created role $roleName"
  }
  Invoke-Aws iam attach-role-policy --role-name $roleName --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
  $policy = Join-Path $temp "$service-access.json"
  $tableArn = "arn:aws:dynamodb:${Region}:${account}:table/$($c.Table)"
  $actionList = ($c.Actions | ForEach-Object { '"' + $_ + '"' }) -join ','
  $statements = @('{"Effect":"Allow","Action":[' + $actionList + '],"Resource":"' + $tableArn + '"}')
  if ($service -eq 'tutor') {
    $problemsArn = "arn:aws:dynamodb:${Region}:${account}:table/$($config.problems.Table)"
    $statements += '{"Effect":"Allow","Action":["dynamodb:GetItem"],"Resource":"' + $problemsArn + '"}'
    $modelId = $settings.bedrockModelId
    $foundationId = $modelId -replace '^(us|eu|apac|global)\.', ''
    $modelArns = '"arn:aws:bedrock:*::foundation-model/' + $foundationId + '","arn:aws:bedrock:' + $Region + ':' + $account + ':inference-profile/' + $modelId + '"'
    $statements += '{"Effect":"Allow","Action":["bedrock:InvokeModel"],"Resource":[' + $modelArns + ']}'
  }
  Set-Content -Encoding ascii $policy ('{"Version":"2012-10-17","Statement":[' + ($statements -join ',') + ']}')
  Invoke-Aws iam put-role-policy --role-name $roleName --policy-name "$function-access" --policy-document "file://$($policy -replace '\\','/')"
  if ($roleIsNew) { Write-Host 'waiting for the new role to become usable...'; Start-Sleep -Seconds 12 }

  $zip = Join-Path $temp "$service.zip"
  New-LambdaZip $service $zip
  $zipArg = "fileb://$($zip -replace '\\','/')"
  $envFile = Join-Path $temp "$service-env.json"
  $variables = @{
    ALLOWED_ORIGIN    = $AllowedOrigin
    COGNITO_ISSUER    = $settings.cognitoIssuer
    COGNITO_CLIENT_ID = $settings.cognitoClientId
  }
  if ($service -eq 'tutor') { $variables.BEDROCK_MODEL_ID = $settings.bedrockModelId }
  $lambdaEnv = @{ Variables = $variables }
  $timeout = 10
  if ($c.Timeout) { $timeout = $c.Timeout }
  Set-Content -Encoding ascii $envFile ($lambdaEnv | ConvertTo-Json -Depth 4 -Compress)
  $envArg = "file://$($envFile -replace '\\','/')"
  $handler = "$service/index.handler"

  if (Test-Aws lambda get-function --function-name $function --region $Region) {
    Invoke-Aws lambda update-function-configuration --function-name $function --region $Region `
      --handler $handler --environment $envArg --timeout $timeout --memory-size 512 | Out-Null
    Invoke-Aws lambda wait function-updated --function-name $function --region $Region
    Invoke-Aws lambda update-function-code --function-name $function --region $Region --zip-file $zipArg --query LastModified | Out-Null
    Invoke-Aws lambda wait function-updated --function-name $function --region $Region
    Write-Host "updated function $function"
  } else {
    Invoke-Aws lambda create-function --function-name $function --region $Region --runtime $Runtime `
      --handler $handler --role "arn:aws:iam::${account}:role/$roleName" --zip-file $zipArg `
      --timeout $timeout --memory-size 512 --environment $envArg --query FunctionArn | Out-Null
    Invoke-Aws lambda wait function-active --function-name $function --region $Region
    Write-Host "created function $function"
  }

  if ($c.TtlAttribute) {
    $ttlState = Invoke-Aws dynamodb describe-time-to-live --table-name $c.Table --region $Region `
      --query TimeToLiveDescription.TimeToLiveStatus --output text
    if ($ttlState -eq 'ENABLED' -or $ttlState -eq 'ENABLING') {
      Write-Host "rows in $($c.Table) already expire by $($c.TtlAttribute)"
    } else {
      Invoke-Aws dynamodb update-time-to-live --table-name $c.Table --region $Region `
        --time-to-live-specification "Enabled=true,AttributeName=$($c.TtlAttribute)" | Out-Null
      Write-Host "rows in $($c.Table) expire by $($c.TtlAttribute)"
    }
  }
  if ($c.ReservedConcurrency) {
    if (Test-Aws lambda put-function-concurrency --function-name $function --region $Region `
        --reserved-concurrent-executions $c.ReservedConcurrency) {
      Write-Host "limited $function to $($c.ReservedConcurrency) concurrent runs"
    } else {
      Write-Warning "could not set reserved concurrency for $function (the account's concurrency quota may be too low); continuing"
    }
  }

  $integrationId = (Invoke-Aws apigatewayv2 get-integrations --api-id $ApiId --region $Region `
      --query "Items[?IntegrationUri=='$functionArn'].IntegrationId | [0]" --output text)
  if ($integrationId -eq 'None' -or [string]::IsNullOrEmpty($integrationId)) {
    $integrationId = Invoke-Aws apigatewayv2 create-integration --api-id $ApiId --region $Region `
      --integration-type AWS_PROXY --integration-uri $functionArn --payload-format-version 2.0 `
      --query IntegrationId --output text
    Write-Host "created integration $integrationId"
  }

  $routeJson = (Invoke-Aws apigatewayv2 get-routes --api-id $ApiId --region $Region `
      --query 'Items[].RouteKey' --output json) -join "`n"
  $existingRoutes = ConvertFrom-Json -InputObject $routeJson
  foreach ($route in $c.Routes) {
    if ($existingRoutes -contains $route) {
      Write-Host "route $route exists"
    } else {
      Invoke-Aws apigatewayv2 create-route --api-id $ApiId --region $Region --route-key $route `
        --authorization-type JWT --authorizer-id $AuthorizerId --target "integrations/$integrationId" | Out-Null
      Write-Host "created route $route"
    }
  }

  if ($c.ThrottledRoute) {
    $routeSettings = @{ ($c.ThrottledRoute.Key) = @{ ThrottlingRateLimit = $c.ThrottledRoute.Rate; ThrottlingBurstLimit = $c.ThrottledRoute.Burst } }
    $throttleFile = Join-Path $temp "$service-throttle.json"
    Set-Content -Encoding ascii $throttleFile ($routeSettings | ConvertTo-Json -Depth 4 -Compress)
    if (Test-Aws apigatewayv2 update-stage --api-id $ApiId --region $Region --stage-name '$default' `
        --route-settings "file://$($throttleFile -replace '\\','/')") {
      Write-Host "throttled $($c.ThrottledRoute.Key) to $($c.ThrottledRoute.Rate) requests/second"
    } else {
      Write-Warning "could not set the request rate limit for $($c.ThrottledRoute.Key); continuing"
    }
  }

  $hasPermission = Test-Aws lambda get-policy --function-name $function --region $Region
  $policyText = ''
  if ($hasPermission) { $policyText = Invoke-Aws lambda get-policy --function-name $function --region $Region --query Policy --output text }
  if ($policyText -notmatch 'apigw-invoke') {
    Invoke-Aws lambda add-permission --function-name $function --region $Region --statement-id apigw-invoke `
      --action lambda:InvokeFunction --principal apigateway.amazonaws.com `
      --source-arn "arn:aws:execute-api:${Region}:${account}:$ApiId/*/*/$service*" | Out-Null
    Write-Host 'allowed API Gateway to call the function'
  }
}

$origins = @($AllowedOrigin -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
$corsFile = Join-Path $temp 'api-cors.json'
$corsConfig = @{
  AllowOrigins = $origins
  AllowMethods = @('GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS')
  AllowHeaders = @('authorization', 'content-type')
  MaxAge       = 86400
}
Set-Content -Encoding ascii $corsFile ($corsConfig | ConvertTo-Json -Depth 4 -Compress)
Invoke-Aws apigatewayv2 update-api --api-id $ApiId --region $Region `
  --cors-configuration "file://$($corsFile -replace '\\','/')" `
  --query 'CorsConfiguration.AllowOrigins' --output json | Out-Null
Write-Host "API CORS origins: $($origins -join ', ')"

Write-Host "`nDone."
