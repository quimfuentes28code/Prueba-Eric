#include "NoclipPawn.h"

#include "Camera/CameraComponent.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"

ANoclipPawn::ANoclipPawn()
{
	PrimaryActorTick.bCanEverTick = true;

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camara"));
	RootComponent = Camera;
	Camera->bUsePawnControlRotation = true;
	Camera->FieldOfView = 70.f;

	// Sin colisiones: atraviesa terreno, edificios y agua
	SetActorEnableCollision(false);
	bUseControllerRotationPitch = false;
	bUseControllerRotationYaw = false;
	bUseControllerRotationRoll = false;
}

void ANoclipPawn::BeginPlay()
{
	Super::BeginPlay();
	SetActorEnableCollision(false);
	if (APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		PC->SetInputMode(FInputModeGameOnly());
		PC->bShowMouseCursor = false;
	}
}

void ANoclipPawn::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	APlayerController* PC = Cast<APlayerController>(GetController());
	if (!PC)
	{
		return;
	}

	// ---- Mirar con el ratón
	float MouseX = 0.f, MouseY = 0.f;
	PC->GetInputMouseDelta(MouseX, MouseY);
	FRotator Rot = PC->GetControlRotation();
	Rot.Yaw += MouseX * MouseSensitivity;
	const FRotator::FReal NewPitch = FRotator::NormalizeAxis(Rot.Pitch) + MouseY * MouseSensitivity * (bInvertY ? -1.f : 1.f);
	Rot.Pitch = FMath::Clamp<FRotator::FReal>(NewPitch, -89.0, 89.0);
	Rot.Roll = 0.f;
	PC->SetControlRotation(Rot);

	// ---- Rueda: velocidad base
	if (PC->WasInputKeyJustPressed(EKeys::MouseScrollUp))
	{
		BaseSpeed = FMath::Min(BaseSpeed * 1.2f, 200000.f);
	}
	if (PC->WasInputKeyJustPressed(EKeys::MouseScrollDown))
	{
		BaseSpeed = FMath::Max(BaseSpeed / 1.2f, 100.f);
	}

	// ---- V: vista general
	if (PC->WasInputKeyJustPressed(EKeys::V))
	{
		SetActorLocation(OverviewLocation);
		PC->SetControlRotation((OverviewTarget - OverviewLocation).Rotation());
		Velocity = FVector::ZeroVector;
		return;
	}

	// ---- Movimiento hacia donde se mira
	auto Down = [PC](const FKey& K) { return PC->IsInputKeyDown(K) ? 1.f : 0.f; };
	const float Fwd = Down(EKeys::W) + Down(EKeys::Up) - Down(EKeys::S) - Down(EKeys::Down);
	const float Side = Down(EKeys::D) + Down(EKeys::Right) - Down(EKeys::A) - Down(EKeys::Left);
	const float Vert = FMath::Clamp(Down(EKeys::SpaceBar) + Down(EKeys::E)
		- Down(EKeys::LeftControl) - Down(EKeys::C) - Down(EKeys::Q), -1.f, 1.f);

	const FRotationMatrix M(Rot);
	FVector Dir = M.GetScaledAxis(EAxis::X) * Fwd + M.GetScaledAxis(EAxis::Y) * Side + FVector::UpVector * Vert;
	Dir = Dir.GetClampedToMaxSize(1.f);

	float Speed = BaseSpeed;
	if (PC->IsInputKeyDown(EKeys::LeftShift) || PC->IsInputKeyDown(EKeys::RightShift))
	{
		Speed *= TurboMultiplier;
	}
	if (PC->IsInputKeyDown(EKeys::LeftAlt))
	{
		Speed *= SlowMultiplier;
	}

	const FVector Target = Dir * Speed;
	const float A = 1.f - FMath::Exp(-Responsiveness * DeltaSeconds);
	Velocity += (Target - Velocity) * A;
	if (Velocity.SizeSquared() > 1.f)
	{
		SetActorLocation(GetActorLocation() + Velocity * DeltaSeconds, false, nullptr, ETeleportType::TeleportPhysics);
	}
}
