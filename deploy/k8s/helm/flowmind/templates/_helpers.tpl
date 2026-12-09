{{/* 通用名称、标签与发布模式辅助模板 */}}

{{- define "flowmind.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "flowmind.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{- define "flowmind.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "flowmind.selectorLabels" -}}
app.kubernetes.io/name: {{ include "flowmind.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "flowmind.labels" -}}
helm.sh/chart: {{ include "flowmind.chart" . }}
{{ include "flowmind.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "flowmind.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "flowmind.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/* 当前承接流量的轨道：蓝绿模式为 activeColor，其余为 stable */}}
{{- define "flowmind.activeTrack" -}}
{{- if eq .Values.rollout.strategy "blueGreen" -}}
{{- .Values.blueGreen.activeColor -}}
{{- else -}}
stable
{{- end -}}
{{- end -}}

{{/* 当前对外服务的 API Deployment 名称（HPA / PDB 引用） */}}
{{- define "flowmind.apiDeploymentName" -}}
{{- if eq .Values.rollout.strategy "blueGreen" -}}
{{- printf "%s-api-%s" (include "flowmind.fullname" .) .Values.blueGreen.activeColor -}}
{{- else -}}
{{- printf "%s-api" (include "flowmind.fullname" .) -}}
{{- end -}}
{{- end -}}

{{/* 镜像地址：调用方式 (dict "root" . "tag" "v1.2.3") */}}
{{- define "flowmind.image" -}}
{{- $tag := .tag | default .root.Values.image.tag -}}
{{- printf "%s:%s" .root.Values.image.repository (toString $tag) -}}
{{- end -}}
