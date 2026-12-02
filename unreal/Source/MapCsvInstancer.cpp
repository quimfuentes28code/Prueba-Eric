#include "MapCsvInstancer.h"

#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "UObject/ConstructorHelpers.h"

static const TCHAR* GTreeTypes[] = {
	TEXT("SNOWPINE"), TEXT("PINE"), TEXT("JUNGLE"), TEXT("PALM"), TEXT("OAK"), TEXT("CHERRY"), TEXT("ACACIA"),
	TEXT("POPLAR"), TEXT("DEAD"), TEXT("CACTUS"), TEXT("BUSH"), TEXT("SWAMPTREE"), TEXT("ROCK")};

AMapCsvInstancer::AMapCsvInstancer()
{
	PrimaryActorTick.bCanEverTick = false;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Raiz"));
	CsvFile.FilePath = TEXT("MapaImport/arboles.csv");

	for (const TCHAR* T : GTreeTypes)
	{
		MeshPerType.Add(FName(T), nullptr);
	}

	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cone(TEXT("/Engine/BasicShapes/Cone.Cone"));
	if (Cone.Succeeded())
	{
		PlaceholderMesh = Cone.Object;
	}
}

void AMapCsvInstancer::ClearInstances()
{
	TArray<UHierarchicalInstancedStaticMeshComponent*> Comps;
	GetComponents(Comps);
	for (UHierarchicalInstancedStaticMeshComponent* C : Comps)
	{
		RemoveInstanceComponent(C);
		C->DestroyComponent();
	}
}

void AMapCsvInstancer::ImportInstances()
{
	Modify();
	ClearInstances();

	FString Path = CsvFile.FilePath;
	if (FPaths::IsRelative(Path))
	{
		Path = FPaths::Combine(FPaths::ProjectDir(), Path);
	}
	TArray<FString> Lines;
	if (!FFileHelper::LoadFileToStringArray(Lines, *Path))
	{
		UE_LOG(LogTemp, Error, TEXT("MapCsvInstancer: no se pudo leer %s"), *Path);
		return;
	}

	TMap<FName, UHierarchicalInstancedStaticMeshComponent*> ByType;
	UWorld* World = GetWorld();
	FCollisionQueryParams Query(SCENE_QUERY_STAT(MapCsvInstancer), false, this);
	int32 Count = 0;

	for (int32 L = 1; L < Lines.Num(); ++L) // la línea 0 es la cabecera
	{
		TArray<FString> F;
		Lines[L].ParseIntoArray(F, TEXT(","), false);
		if (F.Num() < 9)
		{
			continue;
		}
		const FName Type(*F[0]);
		FVector Loc(FCString::Atof(*F[1]), FCString::Atof(*F[2]), FCString::Atof(*F[3]));
		const float Yaw = FCString::Atof(*F[4]);
		const float Scale = FCString::Atof(*F[5]);
		const float R = FCString::Atof(*F[6]) / 255.f, G = FCString::Atof(*F[7]) / 255.f, B = FCString::Atof(*F[8]) / 255.f;

		UStaticMesh* Mesh = nullptr;
		if (TObjectPtr<UStaticMesh>* Found = MeshPerType.Find(Type))
		{
			Mesh = Found->Get();
		}
		const bool bPlaceholder = (Mesh == nullptr);
		if (bPlaceholder)
		{
			Mesh = PlaceholderMesh;
		}
		if (!Mesh)
		{
			continue;
		}

		if (bSnapToGround && World)
		{
			FHitResult Hit;
			if (World->LineTraceSingleByChannel(Hit, Loc + FVector(0, 0, 100000.f), Loc - FVector(0, 0, 100000.f), ECC_WorldStatic, Query))
			{
				Loc.Z = Hit.ImpactPoint.Z;
			}
		}

		UHierarchicalInstancedStaticMeshComponent* Comp = ByType.FindRef(Type);
		if (!Comp)
		{
			const FName CompName = MakeUniqueObjectName(this, UHierarchicalInstancedStaticMeshComponent::StaticClass(),
				FName(*FString::Printf(TEXT("Arboles_%s"), *Type.ToString())));
			Comp = NewObject<UHierarchicalInstancedStaticMeshComponent>(this, CompName, RF_Transactional);
			Comp->CreationMethod = EComponentCreationMethod::Instance;
			Comp->SetupAttachment(RootComponent);
			Comp->SetStaticMesh(Mesh);
			if (bPlaceholder && PlaceholderMaterial)
			{
				Comp->SetMaterial(0, PlaceholderMaterial);
			}
			Comp->SetMobility(EComponentMobility::Static);
			Comp->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			Comp->NumCustomDataFloats = 3;
			if (CullDistance > 0)
			{
				Comp->SetCullDistances(0, CullDistance);
			}
			AddInstanceComponent(Comp);
			Comp->RegisterComponent();
			ByType.Add(Type, Comp);
		}

		FVector S(Scale * ScaleMultiplier);
		FVector Offset = FVector::ZeroVector;
		if (bPlaceholder)
		{
			const float H = PlaceholderHeightCm / 100.f * Scale;
			S = FVector(H * 0.4f, H * 0.4f, H);
			Offset.Z = 50.f * H; // el cono de Unreal tiene el pivote en el centro
		}
		const int32 Idx = Comp->AddInstance(FTransform(FRotator(0, Yaw, 0), Loc + Offset, S), true);
		Comp->SetCustomDataValue(Idx, 0, R, false);
		Comp->SetCustomDataValue(Idx, 1, G, false);
		Comp->SetCustomDataValue(Idx, 2, B, false);
		++Count;
	}

	for (auto& Pair : ByType)
	{
		Pair.Value->MarkRenderStateDirty();
	}
	UE_LOG(LogTemp, Log, TEXT("MapCsvInstancer: %d instancias en %d tipos"), Count, ByType.Num());
}
